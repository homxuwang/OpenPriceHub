import { handleAccounts } from './routes/accounts';
import { handleOperations } from './routes/operations';
import { handleUnified, loadUnified } from './routes/unified';
import { scheduledOperations } from './services/operations';
import { handleWebsites } from './routes/websites';
import { handlePlatforms } from './routes/platforms';
import { handleModels } from './routes/models';
import { handlePrices } from './routes/prices';
import { handleSubmit } from './routes/submit';
import { handleAdmin } from './routes/admin';
import { handleCatalog } from './routes/catalog';
import { handleFeedback } from './routes/feedback';
import type { Env } from '../shared/types';
import type { UnifiedCatalog } from '../shared/unifiedCatalog';

const CORE_SITEMAP_SUFFIXES = [
  '',
  '/tools',
  '/websites',
  '/alternatives',
  '/calculator',
  '/guides',
  '/about',
  '/feedback',
  '/submit',
  '/submit/website',
];

export function buildRobotsTxt(origin: string): string {
  const cleanOrigin = origin.replace(/\/$/, '');
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /admin',
    'Disallow: /zh/admin',
    'Disallow: /en/admin',
    'Disallow: /zh/account',
    'Disallow: /en/account',
    'Disallow: /zh/discovery-lab',
    'Disallow: /en/discovery-lab',
    `Sitemap: ${cleanOrigin}/sitemap.xml`,
    '',
  ].join('\n');
}

export function buildSitemapXml(origin: string, catalog?: UnifiedCatalog | null): string {
  const paths: string[] = [];
  for (const suffix of CORE_SITEMAP_SUFFIXES) {
    paths.push(`/zh${suffix}`, `/en${suffix}`);
  }

  if (catalog) {
    const productById = new Map(catalog.products.map((p) => [p.id, p]));
    for (const product of catalog.products) {
      paths.push(`/zh/tools/${product.slug}`, `/en/tools/${product.slug}`);
    }
    const altOriginals = new Set(catalog.alternatives.map((a) => a.originalId));
    for (const origId of altOriginals) {
      const orig = productById.get(origId);
      if (orig) {
        paths.push(`/zh/alternatives/${orig.slug}`, `/en/alternatives/${orig.slug}`);
      }
    }
    for (const alt of catalog.alternatives) {
      const orig = productById.get(alt.originalId);
      const target = productById.get(alt.alternativeId);
      if (orig && target) {
        const pair = `${orig.slug}-vs-${target.slug}`;
        paths.push(`/zh/compare/${pair}`, `/en/compare/${pair}`);
      }
    }
  }

  const unique = [...new Set(paths)];
  const entries = unique
    .map((path) => {
      const loc = new URL(path, origin).href.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
      return `<url><loc>${loc}</loc></url>`;
    })
    .join('');

  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries}</urlset>`;
}

export default {
  async scheduled(_event: unknown, env: Env, ctx: { waitUntil(p: Promise<unknown>): void }) {
    ctx.waitUntil(scheduledOperations(env));
  },
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) return handleAPI(request, env);
    if (url.pathname === '/') {
      return Response.redirect(url.origin + '/zh' + url.search, 302);
    }
    const origin = env.SITE_URL || url.origin;
    if (url.pathname === '/robots.txt') {
      return new Response(buildRobotsTxt(origin), {
        headers: { 'Content-Type': 'text/plain;charset=UTF-8', 'Cache-Control': 'public, max-age=300' },
      });
    }
    if (url.pathname === '/sitemap.xml') {
      let catalog: UnifiedCatalog | null = null;
      try {
        catalog = await loadUnified(env);
      } catch (err) {
        console.warn('Sitemap fell back to core paths:', err instanceof Error ? err.name : 'unknown');
      }
      return new Response(buildSitemapXml(origin, catalog), {
        headers: { 'Content-Type': 'application/xml;charset=UTF-8', 'Cache-Control': 'public, max-age=300' },
      });
    }
    return env.ASSETS.fetch(request);
  },
};

async function handleAPI(request: Request, env: Env) {
  const url = new URL(request.url);
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Key',
  };
  if (request.method === 'OPTIONS') return new Response(null, { headers });
  try {
    if (url.pathname.startsWith('/api/accounts/')) return await handleAccounts(request, env, headers);
    if (url.pathname.startsWith('/api/operations/')) return await handleOperations(request, env, headers);
    if (url.pathname.startsWith('/api/unified/')) return await handleUnified(request, env, headers);
    if (url.pathname === '/api/websites' || url.pathname.startsWith('/api/websites/')) {
      return await handleWebsites(request, env, headers);
    }
    if (url.pathname === '/api/feedback' || url.pathname.startsWith('/api/feedback/')) {
      return await handleFeedback(request, env, headers);
    }
    if (url.pathname.startsWith('/api/catalog')) return await handleCatalog(request, env, headers);
    if (url.pathname.startsWith('/api/platforms')) return await handlePlatforms(request, env, headers);
    if (url.pathname.startsWith('/api/models')) return await handleModels(request, env, headers);
    if (url.pathname.startsWith('/api/prices')) return await handlePrices(request, env, headers);
    if (url.pathname === '/api/submit') return await handleSubmit(request, env, headers);
    if (url.pathname.startsWith('/api/admin')) return await handleAdmin(request, env, headers);
    return Response.json({ success: false, error: 'Not found' }, { status: 404, headers });
  } catch (error) {
    console.error('API error', error);
    return Response.json(
      {
        success: false,
        error: 'The service is temporarily unavailable. Please try again.',
      },
      { status: 500, headers },
    );
  }
}
