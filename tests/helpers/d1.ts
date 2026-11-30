import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Env } from '../../src/shared/types';

type SqliteModule = {
  DatabaseSync: new (path: string) => {
    exec(sql: string): void;
    prepare(sql: string): {
      all(...params: unknown[]): Record<string, unknown>[];
      run(...params: unknown[]): { changes: number | bigint };
    };
    close(): void;
  };
};

let cachedNodeSqlite: SqliteModule | null | undefined;
function getNodeSqlite(): SqliteModule | null {
  if (cachedNodeSqlite !== undefined) return cachedNodeSqlite;
  try {
    const req = createRequire(import.meta.url);
    cachedNodeSqlite = req('node:sqlite') as SqliteModule;
  } catch {
    cachedNodeSqlite = null;
  }
  return cachedNodeSqlite;
}

const OPTIONAL_SEEDS = new Set(['0009_official_vendor_seed.sql', '0010_expanded_official_vendors_seed.sql', '0012_official_monitor_seed.sql', '0013_platform_official_pricing_seed.sql']);

const migrationFiles = (() => {
  const dir = join(process.cwd(), 'migrations');
  return readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((name) => ({ name, sql: readFileSync(join(dir, name), 'utf8') }));
})();

const RETURNS_ROWS = /^\s*(SELECT|PRAGMA|WITH)\b|\bRETURNING\b/i;

export function database(options?: { includeOfficialVendorSeed?: boolean }) {
  const includeOptional = options?.includeOfficialVendorSeed === true;
  const activeMigrations = migrationFiles.filter((m) => includeOptional || !OPTIONAL_SEEDS.has(m.name));
  const sqlite = getNodeSqlite();
  if (sqlite) {
    const conn = new sqlite.DatabaseSync(':memory:');
    conn.exec('PRAGMA foreign_keys = ON');
    for (const m of activeMigrations) {
      conn.exec(m.sql);
    }

    const executeBatch = (statements: { sql: string; values: unknown[] }[]) => {
      conn.exec('BEGIN');
      try {
        const out = statements.map((s) => {
          const prepared = conn.prepare(s.sql);
          if (RETURNS_ROWS.test(s.sql)) {
            const rows = prepared.all(...s.values).map((r) => ({ ...r }));
            return { results: rows, meta: { changes: rows.length } };
          }
          const info = prepared.run(...s.values);
          return { results: [] as Record<string, unknown>[], meta: { changes: Number(info.changes) } };
        });
        conn.exec('COMMIT');
        return out;
      } catch (err) {
        try {
          conn.exec('ROLLBACK');
        } catch {
          // Transaction may already be rolled back by SQLite ABORT/ROLLBACK trigger.
        }
        throw err;
      }
    };

    class Statement {
      constructor(readonly sql: string, readonly values: unknown[] = []) {}
      bind(...v: unknown[]) {
        return new Statement(this.sql, v);
      }
      async all() {
        return executeBatch([this])[0];
      }
      async first() {
        return executeBatch([this])[0].results[0] || null;
      }
      async run() {
        return executeBatch([this])[0];
      }
    }

    return {
      env: {
        ADMIN_KEY: 'test-only-bootstrap-key-for-operations',
        SITE_URL: 'https://test.example.com',
        DB: {
          prepare: (s: string) => new Statement(s),
          batch: async (s: Statement[]) => executeBatch(s),
        },
      } as unknown as Env,
      sql: (s: string, v: unknown[] = []) => executeBatch([{ sql: s, values: v }])[0].results as any[],
      close: () => conn.close(),
    };
  }

  // Fallback for Node runtimes without built-in node:sqlite.
  const folder = mkdtempSync(join(tmpdir(), 'oph-real-data-test-'));
  const file = join(folder, 'db.sqlite');
  execFileSync('python3', [
    '-c',
    `import sqlite3,pathlib,sys\nc=sqlite3.connect(sys.argv[1])\nc.execute('PRAGMA synchronous=OFF')\nfor p in sorted(pathlib.Path('migrations').glob('*.sql')):c.executescript(p.read_text())\nc.close()`,
    file,
  ]);
  const python = `import sqlite3,json,sys
c=sqlite3.connect(sys.argv[1]);c.row_factory=sqlite3.Row;c.execute('PRAGMA foreign_keys=ON');c.execute('PRAGMA synchronous=OFF')
x=json.load(sys.stdin)
try:
 c.execute('BEGIN');out=[]
 for s in x:
  q=c.execute(s['sql'],s['values']);out.append({'results':[dict(r) for r in q.fetchall()] if q.description else [],'meta':{'changes':q.rowcount}})
 c.commit();print(json.dumps(out))
except Exception as e:
 c.rollback();print(str(e),file=sys.stderr);sys.exit(1)
`;
  const run = (s: { sql: string; values: unknown[] }[]) =>
    JSON.parse(execFileSync('python3', ['-c', python, file], { input: JSON.stringify(s), encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }));
  class Statement {
    constructor(readonly sql: string, readonly values: unknown[] = []) {}
    bind(...v: unknown[]) {
      return new Statement(this.sql, v);
    }
    async all() {
      return run([this])[0];
    }
    async first() {
      return run([this])[0].results[0] || null;
    }
    async run() {
      return run([this])[0];
    }
  }
  return {
    env: {
      ADMIN_KEY: 'test-only-bootstrap-key-for-operations',
      SITE_URL: 'https://test.example.com',
      DB: { prepare: (s: string) => new Statement(s), batch: async (s: any[]) => run(s) },
    } as unknown as Env,
    sql: (s: string, v: unknown[] = []) => run([{ sql: s, values: v }])[0].results,
    close: () => rmSync(folder, { recursive: true, force: true }),
  };
}
