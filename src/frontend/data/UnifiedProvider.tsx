import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  UnifiedApiRepository,
  unifiedFromCatalog,
  unifiedTools,
  type UnifiedCatalog,
} from '../../shared/unifiedCatalog';
import { bundledCatalog } from '../../shared/catalog/logic';
import { MOCK_TOOLS } from '../mock/tools';
import { useLocale } from '../i18n';
import type { Tool } from '../../shared/types';

const mode =
  import.meta.env.VITE_CATALOG_MODE === 'mock'
    ? 'mock'
    : import.meta.env.VITE_CATALOG_MODE === 'static'
      ? 'static'
      : 'api';

const staticCatalog = mode === 'static' ? unifiedFromCatalog(bundledCatalog) : null;
const staticTools = staticCatalog ? unifiedTools(staticCatalog) : [];

interface UnifiedContextValue {
  tools: Tool[];
  catalog: UnifiedCatalog | null;
  loading: boolean;
  error: string | null;
  simulated: boolean;
  staticPreview: boolean;
  lastCheckedAt: string | null;
  revisionUpdated: boolean;
  refresh: () => void;
}

const Context = createContext<UnifiedContextValue>({
  tools: mode === 'mock' ? MOCK_TOOLS : mode === 'static' ? staticTools : [],
  catalog: staticCatalog,
  loading: mode === 'api',
  error: null,
  simulated: mode === 'mock',
  staticPreview: mode === 'static',
  lastCheckedAt: null,
  revisionUpdated: false,
  refresh: () => {},
});

export function UnifiedProvider({ children }: { children: ReactNode }) {
  const [catalog, setCatalog] = useState<UnifiedCatalog | null>(staticCatalog);
  const [loading, setLoading] = useState(mode === 'api');
  const [error, setError] = useState<string | null>(null);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [revisionUpdated, setRevisionUpdated] = useState(false);
  const activeRef = useRef(true);
  const controllerRef = useRef<AbortController | undefined>(undefined);
  const revisionRef = useRef<string | null>(null);

  const refresh = useCallback(() => {
    if (mode !== 'api') return;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;

    new UnifiedApiRepository()
      .load(controller.signal)
      .then((c) => {
        if (!activeRef.current) return;
        if (revisionRef.current && revisionRef.current !== c.revision) {
          setRevisionUpdated(true);
        }
        revisionRef.current = c.revision;
        setCatalog(c);
        setError(null);
        setLastCheckedAt(new Date().toISOString());
      })
      .catch((e) => {
        if (activeRef.current && e.name !== 'AbortError') {
          setError('真实目录暂时不可用 / Published catalog unavailable');
        }
      })
      .finally(() => {
        if (activeRef.current) setLoading(false);
      });
  }, []);

  useEffect(() => {
    if (mode !== 'api') return;
    activeRef.current = true;
    refresh();
    const interval = setInterval(refresh, 300000);
    window.addEventListener('focus', refresh);
    return () => {
      activeRef.current = false;
      controllerRef.current?.abort();
      clearInterval(interval);
      window.removeEventListener('focus', refresh);
    };
  }, [refresh]);

  const tools =
    mode === 'mock' ? MOCK_TOOLS : mode === 'static' ? staticTools : catalog ? unifiedTools(catalog) : [];

  return (
    <Context.Provider
      value={{
        tools,
        catalog,
        loading,
        error,
        simulated: mode === 'mock',
        staticPreview: mode === 'static',
        lastCheckedAt,
        revisionUpdated,
        refresh,
      }}
    >
      {children}
    </Context.Provider>
  );
}

export const useUnified = () => useContext(Context);

export function CatalogStatus() {
  const { simulated, staticPreview, loading, error, catalog, revisionUpdated, refresh } = useUnified();
  const zh = useLocale() === 'zh';

  const statusText = simulated
    ? zh
      ? '模拟目录（仅用于功能验证）'
      : 'Mock catalog (for validation only)'
    : staticPreview
      ? zh
        ? '静态预览快照（GitHub Pages，无后端 API） · 原币种价格 · 核验快照日期：2026-10-30'
        : 'Static preview snapshot (GitHub Pages, no backend API) · Original currencies · Snapshot verified: 2026-10-30'
      : error
        ? error
        : loading
          ? zh
            ? '加载已发布目录…'
            : 'Loading published catalog…'
          : zh
            ? '已发布数据库目录 · 原币种价格 · 无价不等于免费'
            : 'Published database catalog · Original currencies · Unknown prices are not free';

  return (
    <div
      className={`mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-sm ${
        error ? 'border-warn/40 bg-warn-soft/50 text-ink' : 'border-line bg-surface text-ink-2'
      }`}
      role="status"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span>{statusText}</span>
        {revisionUpdated && (
          <span className="rounded bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary-700">
            {zh ? '已同步最新版本' : 'Updated to latest revision'}
          </span>
        )}
      </div>
      {!simulated && !staticPreview && (
        <div className="flex items-center gap-3 text-xs text-ink-2">
          {catalog?.revision && (
            <span className="hidden font-mono sm:inline" title={catalog.revision}>
              rev:{catalog.revision.slice(0, 8)}
            </span>
          )}
          <button
            type="button"
            onClick={refresh}
            className="font-medium text-primary hover:text-primary-700"
          >
            {zh ? '刷新目录' : 'Refresh'}
          </button>
        </div>
      )}
    </div>
  );
}
