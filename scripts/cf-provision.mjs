#!/usr/bin/env node
/**
 * Reads CLOUDFLARE_API_TOKEN from config/cloudflare.secrets.local.json (mode 600),
 * discovers the Cloudflare Account ID and workers.dev subdomain,
 * reuses or creates the configured D1 database and KV namespace,
 * and writes config/cloudflare.local.json (mode 600) without printing any secrets.
 */
import { existsSync, readFileSync, writeFileSync, statSync, lstatSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  DEFAULT_CONFIG,
  DEFAULT_SECRETS,
  sanitize,
  validateSettings,
} from './lib/cloudflare-config.mjs';

function parseArgs(argv) {
  const opts = {
    configPath: DEFAULT_CONFIG,
    secretsPath: DEFAULT_SECRETS,
    workerName: process.env.CF_WORKER_NAME || 'openpricehub',
    databaseName: process.env.CF_DATABASE_NAME || 'ai-price-compare',
    kvTitle: process.env.CF_KV_TITLE || 'openpricehub-cache',
    customDomain: process.env.CF_CUSTOM_DOMAIN || null,
    includeSeedData: process.env.CF_INCLUDE_SEED_DATA === 'true',
    target: process.env.CF_TARGET === 'staging' ? 'staging' : 'production',
    notifyFromEmail: process.env.CF_NOTIFY_FROM_EMAIL || undefined,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--config' && argv[i + 1]) opts.configPath = resolve(argv[++i]);
    else if (arg === '--secrets' && argv[i + 1]) opts.secretsPath = resolve(argv[++i]);
    else if (arg === '--worker-name' && argv[i + 1]) opts.workerName = argv[++i];
    else if (arg === '--database-name' && argv[i + 1]) opts.databaseName = argv[++i];
    else if (arg === '--custom-domain' && argv[i + 1]) opts.customDomain = argv[++i];
    else if (arg === '--include-seed-data') opts.includeSeedData = true;
    else if (arg === '--target' && argv[i + 1]) opts.target = argv[++i];
  }
  return opts;
}

async function cfApi(token, path, options = {}) {
  const res = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    signal: AbortSignal.timeout(20000),
  });
  const body = await res.json();
  if (!res.ok || body.success === false) {
    const detail = body.errors?.map((e) => `${e.code}: ${e.message}`).join('; ') || `HTTP ${res.status}`;
    throw new Error(`Cloudflare API ${path} failed: ${detail}`);
  }
  return body.result;
}

async function main() {
  process.umask(0o077);
  const opts = parseArgs(process.argv.slice(2));
  if (!existsSync(opts.secretsPath) || lstatSync(opts.secretsPath).isSymbolicLink()) {
    throw new Error('Missing config/cloudflare.secrets.local.json. Run npm run cf:init first.');
  }
  if (process.platform !== 'win32' && (statSync(opts.secretsPath).mode & 0o077)) {
    throw new Error('Secrets file must have mode 600.');
  }

  const secrets = JSON.parse(readFileSync(opts.secretsPath, 'utf8'));
  const token = secrets.CLOUDFLARE_API_TOKEN;
  if (!token || typeof token !== 'string') {
    throw new Error('CLOUDFLARE_API_TOKEN is missing in local secrets file.');
  }

  try {
    const accounts = await cfApi(token, '/accounts?per_page=20');
    if (!Array.isArray(accounts) || accounts.length === 0) {
      throw new Error('No Cloudflare accounts accessible with this API token.');
    }
    const accountId = process.env.CF_ACCOUNT_ID || accounts[0].id;
    console.log(`Account selected: ${accountId} (${accounts.find((a) => a.id === accountId)?.name || 'default'})`);

    let siteUrl;
    let workersDev = true;
    let customDomain = null;
    if (opts.customDomain) {
      customDomain = opts.customDomain.trim().toLowerCase();
      siteUrl = `https://${customDomain}`;
      workersDev = false;
    } else {
      const sub = await cfApi(token, `/accounts/${accountId}/workers/subdomain`);
      if (!sub?.subdomain) {
        throw new Error('workers.dev subdomain is not enabled on this Cloudflare account. Enable it once in Workers & Pages dashboard.');
      }
      siteUrl = `https://${opts.workerName}.${sub.subdomain}.workers.dev`;
    }

    // Reuse or create D1 database.
    const dbs = await cfApi(token, `/accounts/${accountId}/d1/database?per_page=100`);
    let db = Array.isArray(dbs) ? dbs.find((d) => d.name === opts.databaseName) : null;
    if (!db) {
      db = await cfApi(token, `/accounts/${accountId}/d1/database`, {
        method: 'POST',
        body: JSON.stringify({ name: opts.databaseName }),
      });
      console.log(`Created D1 database: ${db.name} (${db.uuid})`);
    } else {
      console.log(`Reusing D1 database: ${db.name} (${db.uuid})`);
    }

    // Reuse or create KV namespace for Free Tier read cache.
    const kvs = await cfApi(token, `/accounts/${accountId}/storage/kv/namespaces?per_page=100`);
    let kv = Array.isArray(kvs) ? kvs.find((k) => k.title === opts.kvTitle) : null;
    if (!kv) {
      kv = await cfApi(token, `/accounts/${accountId}/storage/kv/namespaces`, {
        method: 'POST',
        body: JSON.stringify({ title: opts.kvTitle }),
      });
      console.log(`Created KV namespace: ${kv.title} (${kv.id})`);
    } else {
      console.log(`Reusing KV namespace: ${kv.title} (${kv.id})`);
    }

    const config = {
      schemaVersion: 1,
      target: opts.target,
      accountId,
      workerName: opts.workerName,
      siteUrl,
      database: {
        name: db.name,
        id: db.uuid,
      },
      kvNamespaceId: kv.id,
      workersDev,
      customDomain,
      includeSeedData: opts.includeSeedData,
      cronSchedules: ['0 1 * * *'],
      automaticFx: true,
      ...(opts.notifyFromEmail ? { notifyFromEmail: opts.notifyFromEmail } : {}),
    };

    validateSettings(config, secrets);
    writeFileSync(opts.configPath, JSON.stringify(config, null, 2) + '\n', { mode: 0o600 });
    console.log(`Provisioned local config ready: ${siteUrl}`);
  } catch (err) {
    console.error(sanitize(err instanceof Error ? err.message : 'Provisioning failed', secrets));
    process.exitCode = 1;
  }
}

main();
