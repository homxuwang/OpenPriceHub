import type { Env } from '../../shared/types';
import { digest } from './auth';
import { publicHttps, type WebsiteDraft } from '../../shared/websiteSubmission';
import { computeCandidateDiff, parsePricingManifest } from '../../shared/pricingManifest';
import { D } from '../../shared/discovery/decimal';
import { decimalNumber, exactValue } from '../../shared/creditPurchase';
import { notifyExpiringDomains } from './notifications';

export async function limitedText(response: Response, limit = 262144): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return '';
  let n = 0;
  let text = '';
  const decoder = new TextDecoder();
  while (true) {
    const r = await reader.read();
    if (r.done) break;
    n += r.value.length;
    if (n > limit) {
      await reader.cancel();
      throw Error('Source response too large');
    }
    text += decoder.decode(r.value, { stream: true });
  }
  return text + decoder.decode();
}

function privateAddress(ip: string): boolean {
  return (
    /^(127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.|224\.|::|fc|fd|fe80|ff)/i.test(ip) ||
    (ip.includes(':') && ip.includes('.'))
  );
}

export async function safeSource(url: string, fetcher: typeof fetch): Promise<string> {
  const u = new URL(publicHttps(url, 'source URL'));
  if ([...u.searchParams.keys()].some((k) => /api.?key|token|secret|password|authorization/i.test(k))) {
    throw Error('Do not put source credentials in public URLs');
  }
  for (const type of ['A', 'AAAA']) {
    const r = await fetcher(
      `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(u.hostname)}&type=${type}`,
      { headers: { Accept: 'application/dns-json' }, signal: AbortSignal.timeout(10000), redirect: 'manual' },
    );
    if (!r.ok) throw Error('Source DNS unavailable');
    const b = (await r.json()) as { Status: number; Answer?: { type: number; data: string }[] };
    if (b.Status !== 0) throw Error('Source DNS failed');
    if (b.Answer?.some((a) => [1, 28].includes(a.type) && privateAddress(a.data))) {
      throw Error('Private source addresses are not allowed');
    }
  }
  return u.href;
}

/**
 * Detects CAPTCHA / anti-bot gates so the monitor immediately stops and escalates to manual verification.
 * Never attempts to bypass, solve, or retry around anti-bot challenges.
 */
export function detectAntiBotBlock(response: Response, bodyPreview = ''): string | null {
  const cfMitigated = response.headers.get('cf-mitigated') || '';
  if (/challenge/i.test(cfMitigated)) {
    return 'Anti-bot challenge header detected; manual verification required';
  }
  if (response.status === 403 || response.status === 429) {
    return `HTTP ${response.status} access/rate gate detected; manual verification required`;
  }
  if (
    /<title>\s*Just a moment\.\.\.\s*<\/title>/i.test(bodyPreview) ||
    /challenges\.cloudflare\.com\/turnstile|g-recaptcha|h-captcha|cf-browser-verification/i.test(bodyPreview)
  ) {
    return 'CAPTCHA or human-verification gate detected; manual verification required';
  }
  return null;
}

/**
 * Strips volatile scripts, styles, and comments from HTML before hashing to reduce false page-change alerts.
 */
export function normalizeHtmlForHash(html: string): string {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

interface Monitor {
  id: string;
  url: string;
  adapter: string;
  manifest_mode?: string | null;
  vendor_slug?: string | null;
  validity_days?: number | null;
  submission_id: string | null;
  interval_hours: number;
  last_attempt_at: string | null;
  last_hash: string | null;
  etag: string | null;
  last_modified: string | null;
  lease_until: string | null;
}

export async function checkSources(env: Env, fetcher: typeof fetch = fetch, force = false) {
  // Cloudflare Free Tier friendly: rotate oldest-checked sources first, cap batch size per scheduled run.
  const limit = force ? 30 : 12;
  const sources = (
    await env.DB.prepare(
      `SELECT * FROM source_monitors
       WHERE enabled = 1
       ORDER BY COALESCE(last_attempt_at, '') ASC, id ASC
       LIMIT ?`,
    )
      .bind(limit)
      .all<Monitor>()
  ).results;

  const results: { id: string; status: string }[] = [];
  for (const s of sources) {
    const now = new Date();
    const stamp = now.toISOString();
    if (!force && s.last_attempt_at && Date.parse(s.last_attempt_at) + s.interval_hours * 3600000 > now.getTime()) {
      continue;
    }

    const lease = await env.DB.prepare(
      'UPDATE source_monitors SET lease_until=?,last_attempt_at=? WHERE id=? AND (lease_until IS NULL OR lease_until<?) AND (?=1 OR last_attempt_at IS NULL OR last_attempt_at<?)',
    )
      .bind(
        new Date(now.getTime() + 120000).toISOString(),
        stamp,
        s.id,
        stamp,
        Number(force),
        new Date(now.getTime() - s.interval_hours * 3600000).toISOString(),
      )
      .run();
    if (!lease.meta.changes) continue;

    let status = 'failed';
    let hash = s.last_hash;
    let error: string | null = null;

    try {
      const url = await safeSource(s.url, fetcher);
      const reqHeaders: Record<string, string> = {
        Accept: s.adapter === 'page-watch' ? 'text/html' : 'application/json',
        'User-Agent': 'OpenPriceHubBot/1.0 (+https://github.com/homxuwang/OpenPriceHub)',
      };
      if (s.etag) reqHeaders['If-None-Match'] = s.etag;
      if (s.last_modified) reqHeaders['If-Modified-Since'] = s.last_modified;

      const response = await fetcher(url, {
        headers: reqHeaders,
        redirect: 'manual',
        signal: AbortSignal.timeout(15000),
      });

      if (response.status === 304 && s.last_hash) {
        status = 'unchanged';
      } else {
        const headerBlock = detectAntiBotBlock(response);
        if (headerBlock) {
          status = 'blocked_manual_required';
          error = headerBlock;
        } else {
          if (!response.ok || response.status === 304) throw Error('Source request failed');
          const text = await limitedText(response);
          const bodyBlock = detectAntiBotBlock(response, text.slice(0, 8192));
          if (bodyBlock) {
            status = 'blocked_manual_required';
            error = bodyBlock;
          } else {
            const hashInput = s.adapter === 'page-watch' ? normalizeHtmlForHash(text) : text;
            hash = await digest(hashInput);
            status =
              hash === s.last_hash
                ? 'unchanged'
                : s.adapter === 'page-watch'
                  ? 'page_changed'
                  : 'collected';

            if (s.adapter === 'website-json-v1' && hash !== s.last_hash) {
              const draft = parsePricingManifest(JSON.parse(text));
              const target = s.submission_id
                ? await env.DB.prepare('SELECT id,version,draft_json FROM website_submissions WHERE id=?')
                    .bind(s.submission_id)
                    .first<{ id: string; version: number; draft_json: string }>()
                : null;
              if (!target) throw Error('Structured source requires an explicitly assigned submission');

              if (JSON.stringify(draft) !== target.draft_json) {
                let diffJson: string | null = null;
                let riskJson: string | null = null;
                try {
                  const currentDraft = JSON.parse(target.draft_json) as WebsiteDraft;
                  const diff = computeCandidateDiff(currentDraft, draft);
                  diffJson = JSON.stringify(diff);
                  riskJson = JSON.stringify(diff.riskFlags);
                } catch {
                  // Keep null diff if legacy draft cannot be parsed.
                }
                await env.DB.prepare(
                  'INSERT OR IGNORE INTO source_candidates(id,source_id,submission_id,base_version,payload_json,diff_summary_json,risk_flags_json,created_at) VALUES(?,?,?,?,?,?,?,?)',
                )
                  .bind(
                    crypto.randomUUID(),
                    s.id,
                    target.id,
                    target.version,
                    JSON.stringify(draft),
                    diffJson,
                    riskJson,
                    stamp,
                  )
                  .run();
                status = 'candidate_pending';
              } else {
                status = 'unchanged';
              }
            }

            await env.DB.prepare('UPDATE source_monitors SET etag=?,last_modified=? WHERE id=?')
              .bind(response.headers.get('ETag'), response.headers.get('Last-Modified'), s.id)
              .run();
          }
        }
      }
    } catch (e) {
      error = e instanceof Error ? e.message.slice(0, 200) : 'Source check failed';
    }

    const finalStatus = status === 'blocked_manual_required' ? 'blocked_manual_required' : error ? 'failed' : status;
    const keepOldHash = !!error;
    await env.DB.batch([
      env.DB.prepare(
        'INSERT INTO source_checks(id,source_id,status,content_hash,error,created_at) VALUES(?,?,?,?,?,?)',
      ).bind(crypto.randomUUID(), s.id, finalStatus, keepOldHash ? s.last_hash : hash, error, stamp),
      env.DB.prepare(
        'UPDATE source_monitors SET lease_until=NULL,last_status=?,last_error=?,last_hash=?,last_success_at=CASE WHEN ? IS NULL THEN ? ELSE last_success_at END WHERE id=?',
      ).bind(finalStatus, error, keepOldHash ? s.last_hash : hash, error, stamp, s.id),
    ]);
    results.push({ id: s.id, status: finalStatus });
  }
  return results;
}

export async function syncFx(env: Env, fetcher: typeof fetch = fetch) {
  const row = await env.DB.prepare('SELECT checked_at FROM fx_snapshots ORDER BY rowid DESC LIMIT 1').first<{
    checked_at: string;
  }>();
  if (row && Date.now() - Date.parse(row.checked_at) < 12 * 3600000) return { skipped: true };

  const url = 'https://api.frankfurter.dev/v1/latest?base=USD';
  const response = await fetcher(url, { redirect: 'manual', signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw Error('FX provider unavailable');

  const body = JSON.parse(await limitedText(response, 65536));
  if (
    body.base !== 'USD' ||
    !/^\d{4}-\d\d-\d\d$/.test(body.date) ||
    !Number.isFinite(Date.parse(body.date)) ||
    Date.parse(body.date) > Date.now() + 86400000 ||
    Date.now() - Date.parse(body.date) > 7 * 86400000 ||
    !body.rates ||
    typeof body.rates !== 'object'
  ) {
    throw Error('Invalid or stale FX response');
  }

  const rates: Record<string, string> = { USD: '1' };
  for (const [code, rate] of Object.entries(body.rates)) {
    if (!/^[A-Z]{3}$/.test(code) || typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) {
      throw Error('Invalid FX rate');
    }
    rates[code] = decimalNumber(rate).text();
    if (D.parse(rates[code]).n <= 0n) throw Error('Unsupported FX precision');
  }
  if (!rates.CNY) throw Error('Required currency missing');

  await env.DB.prepare(
    'INSERT INTO fx_snapshots(id,base_currency,rate_date,rates_json,source_url,checked_at) VALUES(?,?,?,?,?,?)',
  )
    .bind(crypto.randomUUID(), 'USD', body.date, JSON.stringify(rates), url, new Date().toISOString())
    .run();
  return { updated: true };
}

export async function readFx(env: Env, base = 'CNY') {
  if (!/^[A-Z]{3}$/.test(base)) throw Error('Invalid base currency');
  const row = await env.DB.prepare('SELECT * FROM fx_snapshots ORDER BY rowid DESC LIMIT 1').first<{
    rates_json: string;
    rate_date: string;
    checked_at: string;
    source_url: string;
  }>();
  if (!row) throw Error('No synchronized FX snapshot');
  if (!Number.isFinite(Date.parse(row.rate_date)) || Date.now() - Date.parse(row.rate_date) > 7 * 86400000) {
    throw Error('FX snapshot expired');
  }
  const source = JSON.parse(row.rates_json) as Record<string, string>;
  if (!source[base]) throw Error('Base currency unavailable');

  // State uses: 1 unit of each currency = X units of base, inverse of provider quote.
  const rates: Record<string, number> = {};
  const ratesExact: Record<string, string> = {};
  const rateRatios: Record<string, { numerator: string; denominator: string }> = {};
  for (const [code, rate] of Object.entries(source)) {
    const v = D.parse(source[base]).div(D.parse(rate));
    rates[code] = Number(v.text());
    ratesExact[code] = v.text();
    rateRatios[code] = exactValue(v);
  }
  return {
    rates,
    ratesExact,
    rateRatios,
    rateMeta: {
      mode: 'automatic' as const,
      baseCurrency: base,
      source: row.source_url,
      updatedAt: row.rate_date + 'T00:00:00Z',
    },
    checkedAt: row.checked_at,
  };
}

export async function scheduledOperations(env: Env, fetcher: typeof fetch = fetch) {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM auth_sessions WHERE expires_at<?').bind(new Date().toISOString()),
    env.DB.prepare('DELETE FROM auth_limits WHERE expires_at<?').bind(new Date().toISOString()),
  ]);
  const checks = await checkSources(env, fetcher);
  if (env.FX_SYNC_ENABLED === 'true') {
    try {
      await syncFx(env, fetcher);
    } catch {
      console.error('FX sync failed; previous snapshot retained');
    }
  }
  await notifyExpiringDomains(env, fetcher);
  return checks;
}
