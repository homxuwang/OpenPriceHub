import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { database } from './helpers/d1';
import { handleWebsites } from '../src/worker/routes/websites';
import { handleAccounts } from '../src/worker/routes/accounts';
import { handleOperations } from '../src/worker/routes/operations';
import { handleUnified } from '../src/worker/routes/unified';
import { checkSources, normalizeHtmlForHash } from '../src/worker/services/operations';
import { notifyExpiringDomains } from '../src/worker/services/notifications';
import {
  buildPricingManifest,
  computeCandidateDiff,
  parsePricingManifest,
  WELL_KNOWN_PRICING_PATH,
} from '../src/shared/pricingManifest';
import { OFFICIAL_VENDOR_PRESETS } from '../src/shared/vendorPresets';
import { emptyWebsiteDraft, emptyWebsitePlan, type WebsiteDraft } from '../src/shared/websiteSubmission';

vi.stubGlobal('crypto', webcrypto);

let db: ReturnType<typeof database>;
beforeEach(() => {
  db = database();
});
afterEach(() => db.close());

function req(path: string, method = 'GET', body?: unknown, key?: string) {
  return new Request('https://test.example.com/api/' + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(key ? { 'X-Admin-Key': key } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function sampleDraft(amount = '20'): WebsiteDraft {
  return {
    ...emptyWebsiteDraft(),
    name: 'Indie AI Studio',
    website: 'https://indie.example.com',
    pricingUrl: 'https://indie.example.com/pricing',
    plans: [
      {
        ...emptyWebsitePlan(),
        name: 'Pro Monthly',
        billing: 'monthly',
        pricingModels: ['monthly'],
        currency: 'USD',
        amount,
      },
    ],
  };
}

const isDns = (url: RequestInfo | URL) => new URL(String(url)).hostname === 'cloudflare-dns.com';

describe('Cloudflare Free Tier SaaS submission & official fetching workflows', () => {
  it('builds and parses openpricehub-pricing-v1 manifests and computes exact risk diffs', () => {
    const base = sampleDraft('20');
    const manifest = buildPricingManifest(base);
    expect(manifest.spec).toBe('openpricehub-pricing-v1');
    expect(manifest.schemaVersion).toBe(1);
    expect(parsePricingManifest(manifest).plans[0].amount).toBe('20');

    const risky = sampleDraft('0');
    const diffZero = computeCandidateDiff(base, risky);
    expect(diffZero.riskFlags).toContain('price_to_zero');
    expect(diffZero.requiresManualElevation).toBe(true);

    const dropped = sampleDraft('8');
    const diffDrop = computeCandidateDiff(base, dropped);
    expect(diffDrop.riskFlags).toContain('price_drop_over_50pct');

    const removedPlan: WebsiteDraft = { ...base, plans: [] };
    const diffRemoved = computeCandidateDiff(base, removedPlan);
    expect(diffRemoved.riskFlags).toContain('plan_removed');
    expect(diffRemoved.removedPlans).toBe(1);
  });

  it('auto-resolves /.well-known/openpricehub-pricing.json and stores diff + risk flags on candidate', async () => {
    await handleWebsites(
      req('websites/submissions', 'POST', {
        requestId: 'well-known-sub-0000001',
        contactEmail: 'dev@indie.example.com',
        consent: true,
        draft: sampleDraft('20'),
      }),
      db.env,
      {},
    );

    const addRes = await handleOperations(
      req(
        'operations/admin/sources',
        'POST',
        {
          url: 'https://indie.example.com',
          adapter: 'well-known-json-v1',
          submissionId: 'well-known-sub-0000001',
          intervalHours: 12,
          validityDays: 3,
          enabled: true,
        },
        db.env.ADMIN_KEY,
      ),
      db.env,
      {},
    );
    const addBody = (await addRes.json()) as any;
    expect(addRes.status).toBe(200);
    expect(addBody.data.url).toBe('https://indie.example.com' + WELL_KNOWN_PRICING_PATH);

    const manifestPayload = buildPricingManifest(sampleDraft('5'));
    const fetcher = vi.fn(async (url: RequestInfo | URL) =>
      isDns(url)
        ? new Response(JSON.stringify({ Status: 0, Answer: [{ type: 1, data: '93.184.216.34' }] }))
        : new Response(JSON.stringify(manifestPayload)),
    ) as unknown as typeof fetch;

    const checks = await checkSources(db.env, fetcher, true);
    expect(checks[0].status).toBe('candidate_pending');

    const candidate = db.sql('SELECT diff_summary_json, risk_flags_json FROM source_candidates')[0];
    expect(JSON.parse(candidate.risk_flags_json)).toContain('price_drop_over_50pct');
    expect(JSON.parse(candidate.diff_summary_json).modifiedPlans).toBe(1);
  });

  it('immediately escalates anti-bot/CAPTCHA responses to blocked_manual_required without bypassing or altering hash', async () => {
    db.sql(
      "INSERT INTO source_monitors(id,url,adapter,interval_hours,enabled,vendor_slug,validity_days,last_hash) VALUES('s-openai','https://openai.com/api/pricing/','page-watch',12,1,'openai',3,'prev-hash')",
    );
    const cfChallenge = vi.fn(async (url: RequestInfo | URL) =>
      isDns(url)
        ? new Response(JSON.stringify({ Status: 0, Answer: [{ type: 1, data: '93.184.216.34' }] }))
        : new Response('<title>Just a moment...</title>', {
            status: 403,
            headers: { 'cf-mitigated': 'challenge' },
          }),
    ) as unknown as typeof fetch;

    const checks = await checkSources(db.env, cfChallenge, true);
    expect(checks[0].status).toBe('blocked_manual_required');
    const monitor = db.sql("SELECT last_status, last_hash, last_error FROM source_monitors WHERE id='s-openai'")[0];
    expect(monitor.last_status).toBe('blocked_manual_required');
    expect(monitor.last_hash).toBe('prev-hash');
    expect(monitor.last_error).toContain('manual verification required');
  });

  it('normalizes volatile script/style tags in HTML page-watch to avoid false positives', () => {
    const a = '<html><head><script>window.__nonce="abc123"</script><style>.a{}</style></head><body><h1>Pricing $20</h1><!-- ts1 --></body></html>';
    const b = '<html><head><script>window.__nonce="xyz999"</script><style>.b{}</style></head><body><h1>Pricing $20</h1><!-- ts2 --></body></html>';
    expect(normalizeHtmlForHash(a)).toBe(normalizeHtmlForHash(b));
  });

  it('enforces Turnstile verification when TURNSTILE_SECRET_KEY is configured and blocks listed spam domains', async () => {
    const envWithTurnstile = { ...db.env, TURNSTILE_SECRET_KEY: 'test-turnstile-secret-123456' };
    const failRes = await handleWebsites(
      req('websites/submissions', 'POST', {
        requestId: 'turnstile-sub-0000001',
        contactEmail: 'dev@indie.example.com',
        consent: true,
        draft: sampleDraft('20'),
      }),
      envWithTurnstile,
      {},
    );
    expect(failRes.status).toBe(403);

    const turnstileOk = vi.fn(async () => new Response(JSON.stringify({ success: true }))) as unknown as typeof fetch;
    const okRes = await handleWebsites(
      req('websites/submissions', 'POST', {
        requestId: 'turnstile-sub-0000002',
        contactEmail: 'dev@indie.example.com',
        consent: true,
        turnstileToken: 'valid-token',
        draft: sampleDraft('20'),
      }),
      envWithTurnstile,
      {},
      turnstileOk,
    );
    expect(okRes.status).toBe(200);

    // Account registration also respects Turnstile when enabled.
    const regBlocked = await handleAccounts(
      req('accounts/register', 'POST', { email: 'bot@example.com', password: 'password-123456' }),
      envWithTurnstile,
      {},
    );
    expect(regBlocked.status).toBe(403);

    // Anti-spam domain blocklist rejects submissions from blocked hosts.
    await handleOperations(
      req(
        'operations/admin/blocked-domains',
        'POST',
        { hostname: 'indie.example.com', reason: 'Spam test' },
        db.env.ADMIN_KEY,
      ),
      db.env,
      {},
    );
    const blockedSub = await handleWebsites(
      req('websites/submissions', 'POST', {
        requestId: 'blocked-sub-00000001',
        contactEmail: 'dev@indie.example.com',
        consent: true,
        draft: sampleDraft('20'),
      }),
      db.env,
      {},
    );
    expect(blockedSub.status).toBe(403);
  });

  it('sends Resend email notifications on review decisions and domain expiry without logging raw emails', async () => {
    const envWithEmail = {
      ...db.env,
      RESEND_API_KEY: 're_test_1234567890abcdef',
      NOTIFY_FROM_EMAIL: 'OpenPriceHub <noreply@openpricehub.example.com>',
    };
    const sentPayloads: any[] = [];
    const resendFetcher = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      sentPayloads.push(JSON.parse(String(init?.body || '{}')));
      return new Response(JSON.stringify({ id: 'email-1' }), { status: 200 });
    }) as unknown as typeof fetch;

    await handleWebsites(
      req('websites/submissions', 'POST', {
        requestId: 'notify-sub-000000001',
        contactEmail: 'owner@indie.example.com',
        consent: true,
        draft: sampleDraft('20'),
      }),
      envWithEmail,
      {},
      resendFetcher,
    );

    const pubRes = await handleWebsites(
      req(
        'websites/admin/submissions/notify-sub-000000001',
        'PUT',
        { action: 'publish', version: 1, draft: sampleDraft('20'), confirmed: true, notes: 'Verified' },
        db.env.ADMIN_KEY,
      ),
      envWithEmail,
      {},
      resendFetcher,
    );
    expect(pubRes.status).toBe(200);
    expect(sentPayloads).toHaveLength(1);
    expect(sentPayloads[0].to).toEqual(['owner@indie.example.com']);

    const logs = db.sql('SELECT recipient_hash, event_type, status FROM notification_logs');
    expect(logs).toHaveLength(1);
    expect(logs[0].status).toBe('sent');
    expect(logs[0].recipient_hash).not.toContain('owner@indie.example.com');
    expect(logs[0].recipient_hash).toHaveLength(64);

    // Domain expiry reminder within 5 days (deduplicated on repeat call).
    db.sql(
      "INSERT INTO users(id,email,password_hash,salt,iterations,role,disabled,created_at) VALUES('u1','dev@indie.example.com','h','s',100000,'developer',0,'2026-01-01')",
    );
    const soon = new Date(Date.now() + 2 * 86400000).toISOString();
    db.sql(
      "INSERT INTO domain_claims(id,user_id,hostname,token,expires_at,verified_at) VALUES('dc1','u1','indie.example.com','openpricehub=abc',?,'2026-11-01')",
      [soon],
    );
    expect(await notifyExpiringDomains(envWithEmail, resendFetcher)).toBe(1);
    expect(await notifyExpiringDomains(envWithEmail, resendFetcher)).toBe(0);
  });

  it('caches /api/unified/catalog in KV and invalidates on publish', async () => {
    const store = new Map<string, string>();
    const kv = {
      get: vi.fn(async (k: string) => store.get(k) ?? null),
      put: vi.fn(async (k: string, v: string) => {
        store.set(k, v);
      }),
      delete: vi.fn(async (k: string) => {
        store.delete(k);
      }),
    };
    const envWithKv = { ...db.env, KV: kv as unknown as KVNamespace };

    const first = await handleUnified(req('unified/catalog'), envWithKv, {});
    expect(first.headers.get('X-OPH-Cache')).toBe('MISS');
    const second = await handleUnified(req('unified/catalog'), envWithKv, {});
    expect(second.headers.get('X-OPH-Cache')).toBe('HIT');

    await handleWebsites(
      req('websites/submissions', 'POST', {
        requestId: 'cache-sub-0000000001',
        contactEmail: 'dev@indie.example.com',
        consent: true,
        draft: sampleDraft('15'),
      }),
      envWithKv,
      {},
    );
    await handleWebsites(
      req(
        'websites/admin/submissions/cache-sub-0000000001',
        'PUT',
        { action: 'publish', version: 1, draft: sampleDraft('15'), confirmed: true },
        db.env.ADMIN_KEY,
      ),
      envWithKv,
      {},
    );
    expect(kv.delete).toHaveBeenCalledWith('unified:catalog:v1');
    const third = await handleUnified(req('unified/catalog'), envWithKv, {});
    expect(third.headers.get('X-OPH-Cache')).toBe('MISS');
  });

  it('includes all 8 requested mainstream official vendor presets', () => {
    const slugs = OFFICIAL_VENDOR_PRESETS.map((v) => v.slug);
    expect(slugs).toEqual(
      expect.arrayContaining([
        'openai',
        'anthropic',
        'replicate',
        'runway',
        'elevenlabs',
        'suno',
        'midjourney',
        'seedance',
      ]),
    );
  });

  it('loads all 13 official vendor seeds (23 total products) with exact prices', async () => {
    const { loadUnified } = await import('../src/worker/routes/unified');
    const { unifiedTools } = await import('../src/shared/unifiedCatalog');
    const seededDb = database({ includeOfficialVendorSeed: true });
    try {
      expect(seededDb.sql('PRAGMA foreign_key_check')).toEqual([]);
      const unified = await loadUnified(seededDb.env);
      const tools = unifiedTools(unified);
      expect(tools.length).toBe(25);
      expect(tools.find((t) => t.slug === 'channel-openai-api')?.priceDisplay).toBe('2.5 USD / 1M tokens');
      expect(tools.find((t) => t.slug === 'channel-anthropic-claude')?.priceDisplay).toBe('3 USD / 1M tokens');
      expect(tools.find((t) => t.slug === 'channel-seedance-volcengine')?.priceDisplay).toBe('46 CNY / 1M tokens');
      expect(tools.find((t) => t.slug === 'channel-google-gemini-api')?.priceDisplay).toBe('0.75 USD / 1M tokens');
      expect(tools.find((t) => t.slug === 'channel-deepseek-api')?.priceDisplay).toBe('0.15 USD / 1M tokens');
      expect(tools.find((t) => t.slug === 'channel-xai-grok-api')?.priceDisplay).toBe('2 USD / 1M tokens');
      expect(tools.find((t) => t.slug === 'channel-mistral-api')?.priceDisplay).toBe('0.5 USD / 1M tokens');
      expect(tools.find((t) => t.slug === 'channel-qwen-dashscope')?.priceDisplay).toBe('0.4 USD / 1M tokens');
      expect(tools.find((t) => t.slug === 'channel-bfl-flux-api')?.priceDisplay).toBe('0.048 USD / image');
      expect(tools.find((t) => t.slug === 'channel-ideogram')?.priceDisplay).toBe('20 USD / monthly');
      expect(tools.find((t) => t.slug === 'channel-minimax-hailuo')?.priceDisplay).toBe('0.08 USD / sec');
      expect(tools.find((t) => t.slug === 'channel-luma-ai')?.priceDisplay).toBe('30 USD / monthly');
      expect(tools.find((t) => t.slug === 'channel-udio')?.priceDisplay).toBe('10 USD / monthly');
      expect(tools.find((t) => t.slug === 'channel-jimeng-cn')?.priceDisplay).toBe('199 CNY / monthly');
      expect(tools.find((t) => t.slug === 'channel-dreamina-global')?.priceDisplay).toBe('15 USD / monthly');
      expect(tools.find((t) => t.slug === 'kling-ai')?.priceDisplay).toBe('66 CNY / monthly');
      expect(tools.find((t) => t.slug === 'kling-ai')?.confidence).toBe('verified');

      // Verified tools appear before outdated tools, and no unverified/pending products remain.
      const verifiedIdx = tools.findIndex((t) => t.confidence === 'verified');
      const lastVerifiedIdx = tools.map((t) => t.confidence).lastIndexOf('verified');
      const firstOutdatedIdx = tools.findIndex((t) => t.confidence === 'outdated');
      expect(verifiedIdx).toBe(0);
      expect(lastVerifiedIdx).toBeLessThan(firstOutdatedIdx);
      expect(tools.some((t) => t.confidence === 'pending')).toBe(false);

      const monitors = seededDb.sql('SELECT id, vendor_slug, enabled FROM source_monitors');
      expect(monitors.length).toBe(21);
      expect(monitors.every((m: any) => m.enabled === 1)).toBe(true);

      // Submit a price change candidate via the daily sync endpoint and verify diff + pending queue.
      const subRow = seededDb.sql("SELECT draft_json FROM website_submissions WHERE id='sub-official-openai'")[0];
      const updatedDraft = JSON.parse(subRow.draft_json);
      updatedDraft.plans[0].components[0].rate = '2.0';
      const candRes = await handleOperations(
        req(
          'operations/admin/candidate/submit',
          'POST',
          {
            sourceId: 'mon-official-openai',
            submissionId: 'sub-official-openai',
            draft: updatedDraft,
          },
          seededDb.env.ADMIN_KEY,
        ),
        seededDb.env,
        {},
      );
      expect(candRes.status).toBe(200);
      const candBody = (await candRes.json()) as any;
      expect(candBody.data.inserted).toBe(true);
      expect(candBody.data.candidateId).toBeTruthy();

      // Submitting unchanged draft returns inserted=false.
      const sameRes = await handleOperations(
        req(
          'operations/admin/candidate/submit',
          'POST',
          {
            sourceId: 'mon-official-openai',
            submissionId: 'sub-official-openai',
            draft: JSON.parse(subRow.draft_json),
          },
          seededDb.env.ADMIN_KEY,
        ),
        seededDb.env,
        {},
      );
      expect(((await sameRes.json()) as any).data.inserted).toBe(false);
    } finally {
      seededDb.close();
    }
  });

  it('stores user feedback, sends email notification when Resend is configured, and lets admins triage it', async () => {
    const { handleFeedback } = await import('../src/worker/routes/feedback');
    const sent: any[] = [];
    const resendFetcher = vi.fn(async (_u: RequestInfo | URL, init?: RequestInit) => {
      sent.push(JSON.parse(String(init?.body || '{}')));
      return new Response(JSON.stringify({ id: 'fb-email-1' }), { status: 200 });
    }) as unknown as typeof fetch;

    const envWithEmail = {
      ...db.env,
      RESEND_API_KEY: 're_test_feedback_key_123456',
      NOTIFY_FROM_EMAIL: 'OpenPriceHub <noreply@openpricehub.example.com>',
      FEEDBACK_TO_EMAIL: 'owner@openpricehub.example.com',
    };

    const submitRes = await handleFeedback(
      req('feedback', 'POST', {
        type: 'missing_vendor',
        title: 'Add Kimi official API pricing',
        referenceUrl: 'https://platform.moonshot.cn/docs/pricing/chat',
        message: 'Please add Moonshot Kimi official API per-million-token rates.',
        contactEmail: 'user@example.com',
      }),
      envWithEmail,
      {},
      resendFetcher,
    );
    expect(submitRes.status).toBe(200);
    const submitBody = (await submitRes.json()) as any;
    expect(submitBody.data.emailStatus).toBe('sent');
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toEqual(['owner@openpricehub.example.com']);

    // Unauthenticated admin access is rejected.
    const unauth = await handleFeedback(req('feedback/admin'), db.env, {});
    expect(unauth.status).toBe(401);

    // Admin can list and resolve feedback.
    const listRes = await handleFeedback(req('feedback/admin', 'GET', undefined, db.env.ADMIN_KEY), db.env, {});
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as any;
    expect(listBody.data.feedback).toHaveLength(1);
    expect(listBody.data.feedback[0].status).toBe('open');

    const updateRes = await handleFeedback(
      req(
        `feedback/admin/${submitBody.data.id}`,
        'PUT',
        { status: 'resolved', adminNotes: 'Queued for next catalog update' },
        db.env.ADMIN_KEY,
      ),
      db.env,
      {},
    );
    expect(updateRes.status).toBe(200);
    expect(db.sql('SELECT status FROM user_feedback WHERE id=?', [submitBody.data.id])[0].status).toBe('resolved');
  });

  it('enforces 8+ strong password policy (uppercase, lowercase, digit, special character)', async () => {
    const weakPasswords = ['12345678', 'Abcdef12', 'abcdef1!', 'ABCDEF1!', 'Ab1!'];
    for (const pw of weakPasswords) {
      const r = await handleAccounts(
        req('accounts/admin/users', 'POST', { email: 'weak@example.com', password: pw, role: 'admin' }, db.env.ADMIN_KEY),
        db.env,
        {},
      );
      expect(r.status).toBe(400);
    }
    const ok = await handleAccounts(
      req('accounts/admin/users', 'POST', { email: 'strong@example.com', password: 'Abcd123!', role: 'admin' }, db.env.ADMIN_KEY),
      db.env,
      {},
    );
    expect(ok.status).toBe(200);
  });
});
