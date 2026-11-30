import type { Env } from '../../shared/types';
import { administrator, readJson, audit } from '../services/auth';
import { readFx, syncFx, checkSources } from '../services/operations';
import { emptyWebsiteDraft, publicHttps, validateWebsiteDraft, type WebsiteDraft } from '../../shared/websiteSubmission';
import { computeCandidateDiff, WELL_KNOWN_PRICING_PATH } from '../../shared/pricingManifest';
import { successResponse, errorResponse } from '../utils/response';

export async function handleOperations(
  request: Request,
  env: Env,
  headers: Record<string, string>,
  fetcher: typeof fetch = fetch,
) {
  const path = new URL(request.url).pathname;
  try {
    if (path === '/api/operations/fx' && request.method === 'GET') {
      return successResponse(
        await readFx(env, new URL(request.url).searchParams.get('base') || 'CNY'),
        undefined,
        { ...headers, 'Cache-Control': 'no-cache' },
      );
    }

    const actor = await administrator(request, env);
    if (!actor) return errorResponse('Administrator required', 401, headers);

    if (path === '/api/operations/admin' && request.method === 'GET') {
      const [
        sources,
        candidates,
        checks,
        auditLogs,
        fxRow,
        listings,
        products,
        models,
        productModels,
        submissions,
        notificationLogs,
        blockedDomains,
      ] = await Promise.all([
        env.DB.prepare('SELECT * FROM source_monitors ORDER BY id').all(),
        env.DB.prepare("SELECT * FROM source_candidates WHERE status='pending' ORDER BY created_at DESC LIMIT 100").all(),
        env.DB.prepare('SELECT * FROM source_checks ORDER BY rowid DESC LIMIT 100').all(),
        env.DB.prepare('SELECT * FROM operations_audit ORDER BY rowid DESC LIMIT 50').all(),
        env.DB.prepare(
          'SELECT base_currency,rate_date,source_url,checked_at,rates_json FROM fx_snapshots ORDER BY rowid DESC LIMIT 1',
        ).first<{
          base_currency: string;
          rate_date: string;
          source_url: string;
          checked_at: string;
          rates_json: string;
        }>(),
        env.DB.prepare(
          'SELECT l.id,c.name,l.category,l.product_id,l.model_id,l.product_model_id FROM channel_listings l JOIN channels c ON c.id=l.channel_id ORDER BY l.created_at DESC LIMIT 200',
        ).all(),
        env.DB.prepare('SELECT id,name,category_id FROM products ORDER BY name LIMIT 200').all(),
        env.DB.prepare('SELECT id,name,category FROM models ORDER BY name LIMIT 200').all(),
        env.DB.prepare('SELECT id,name,product_id FROM product_models ORDER BY name LIMIT 200').all(),
        env.DB.prepare(
          'SELECT id,status,owner_user_id,updated_at,draft_json FROM website_submissions ORDER BY updated_at DESC LIMIT 200',
        ).all<{
          id: string;
          status: string;
          owner_user_id: string | null;
          updated_at: string;
          draft_json: string;
        }>(),
        env.DB.prepare('SELECT * FROM notification_logs ORDER BY rowid DESC LIMIT 50').all(),
        env.DB.prepare('SELECT * FROM blocked_domains ORDER BY created_at DESC LIMIT 200').all(),
      ]);

      const fxSnapshot = fxRow
        ? {
            baseCurrency: fxRow.base_currency,
            rateDate: fxRow.rate_date,
            sourceUrl: fxRow.source_url,
            checkedAt: fxRow.checked_at,
            currencyCount: Object.keys(JSON.parse(fxRow.rates_json)).length,
          }
        : null;

      return successResponse(
        {
          sources: sources.results,
          candidates: candidates.results,
          checks: checks.results,
          auditLogs: auditLogs.results,
          notificationLogs: notificationLogs.results,
          blockedDomains: blockedDomains.results,
          fxSnapshot,
          linkTargets: {
            listings: listings.results,
            products: products.results,
            models: models.results,
            productModels: productModels.results,
            submissions: submissions.results.map((s) => {
              let name = s.id;
              try {
                name = JSON.parse(s.draft_json).name || s.id;
              } catch {
                // Keep ID fallback when draft JSON cannot be parsed.
              }
              return {
                id: s.id,
                name,
                status: s.status,
                ownerUserId: s.owner_user_id,
                updatedAt: s.updated_at,
              };
            }),
          },
        },
        undefined,
        { ...headers, 'Cache-Control': 'no-store' },
      );
    }

    if (path === '/api/operations/admin/sources' && request.method === 'POST') {
      const x = await readJson(request);
      const rawAdapter = x.adapter === 'well-known-json-v1' ? 'website-json-v1' : x.adapter;
      const manifestMode =
        x.adapter === 'well-known-json-v1' || x.manifestMode === 'well-known-v1' ? 'well-known-v1' : 'standard';
      const validityDays = x.validityDays === undefined ? 7 : Number(x.validityDays);
      const vendorSlug = typeof x.vendorSlug === 'string' && x.vendorSlug.trim() ? x.vendorSlug.trim().slice(0, 64) : null;

      if (
        !['page-watch', 'website-json-v1'].includes(rawAdapter) ||
        ![12, 24].includes(x.intervalHours) ||
        ![3, 7, 14, 30].includes(validityDays) ||
        typeof x.enabled !== 'boolean'
      ) {
        return errorResponse('Invalid source configuration', 400, headers);
      }

      let url = publicHttps(x.url, 'source');
      if (manifestMode === 'well-known-v1') {
        const parsed = new URL(url);
        if (parsed.pathname === '/' || parsed.pathname === '') {
          parsed.pathname = WELL_KNOWN_PRICING_PATH;
          url = parsed.href;
        }
      }

      if (
        rawAdapter === 'website-json-v1' &&
        (!x.submissionId ||
          !(await env.DB.prepare('SELECT id FROM website_submissions WHERE id=?').bind(x.submissionId).first()))
      ) {
        return errorResponse('Explicit target submission required', 400, headers);
      }

      const id = crypto.randomUUID();
      await env.DB.prepare(
        'INSERT INTO source_monitors(id,url,adapter,submission_id,interval_hours,enabled,vendor_slug,validity_days,manifest_mode) VALUES(?,?,?,?,?,?,?,?,?)',
      )
        .bind(
          id,
          url,
          rawAdapter,
          x.submissionId || null,
          x.intervalHours,
          Number(x.enabled),
          vendorSlug,
          validityDays,
          manifestMode,
        )
        .run();
      await audit(env, actor.id, 'add-source', id);
      return successResponse({ id, url, manifestMode }, undefined, headers);
    }

    if (path === '/api/operations/admin/blocked-domains' && request.method === 'POST') {
      const x = await readJson(request);
      const hostname = String(x.hostname || '').trim().toLowerCase();
      const reason = String(x.reason || '').trim().slice(0, 500);
      if (!/^(?=.{1,253}$)[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/.test(hostname) || !reason) {
        return errorResponse('Valid public hostname and reason required', 400, headers);
      }
      await env.DB.prepare(
        'INSERT INTO blocked_domains(hostname,reason,created_at) VALUES(?,?,?) ON CONFLICT(hostname) DO UPDATE SET reason=excluded.reason',
      )
        .bind(hostname, reason, new Date().toISOString())
        .run();
      await audit(env, actor.id, 'block-domain', hostname);
      return successResponse({ hostname }, undefined, headers);
    }

    if (path === '/api/operations/admin/blocked-domains' && request.method === 'DELETE') {
      const x = await readJson(request);
      const hostname = String(x.hostname || '').trim().toLowerCase();
      const change = await env.DB.prepare('DELETE FROM blocked_domains WHERE hostname=?').bind(hostname).run();
      if (!change.meta.changes) return errorResponse('Blocked domain not found', 404, headers);
      await audit(env, actor.id, 'unblock-domain', hostname);
      return successResponse({ hostname }, undefined, headers);
    }

    if (path === '/api/operations/admin/check' && request.method === 'POST') {
      return successResponse({ checks: await checkSources(env, fetcher, true) }, undefined, headers);
    }

    if (path === '/api/operations/admin/fx-sync' && request.method === 'POST') {
      return successResponse(await syncFx(env, fetcher), undefined, headers);
    }

    if (path === '/api/operations/admin/candidate' && request.method === 'POST') {
      const x = await readJson(request);
      if (!['apply', 'reject'].includes(x.action)) {
        return errorResponse('Invalid action', 400, headers);
      }
      const c = await env.DB.prepare("SELECT * FROM source_candidates WHERE id=? AND status='pending'")
        .bind(x.id)
        .first<{ id: string; submission_id: string; base_version: number; payload_json: string }>();
      if (!c) return errorResponse('Candidate not pending', 404, headers);

      if (x.action === 'apply') {
        const now = new Date().toISOString();
        await env.DB.batch([
          env.DB.prepare(
            'INSERT INTO website_review_logs(id,submission_id,base_version,action,actor,notes,snapshot_json,created_at) VALUES(?,?,?,?,?,?,?,?)',
          ).bind(
            crypto.randomUUID(),
            c.submission_id,
            c.base_version,
            'save',
            actor.id,
            'Source candidate applied to review draft; not published',
            c.payload_json,
            now,
          ),
          env.DB.prepare('UPDATE website_submissions SET draft_json=?,version=version+1,updated_at=? WHERE id=?').bind(
            c.payload_json,
            now,
            c.submission_id,
          ),
          env.DB.prepare("UPDATE source_candidates SET status='applied' WHERE id=?").bind(c.id),
        ]);
      } else {
        const change = await env.DB.prepare("UPDATE source_candidates SET status='rejected' WHERE id=? AND status='pending'")
          .bind(c.id)
          .run();
        if (!change.meta.changes) return errorResponse('Candidate changed', 409, headers);
      }
      await audit(env, actor.id, 'source-candidate-' + x.action, c.id);
      return successResponse(
        { published: false },
        'Candidate reviewed; publish prices separately in website review',
        headers,
      );
    }

    if (path === '/api/operations/admin/disable-source' && request.method === 'POST') {
      const x = await readJson(request);
      const change = await env.DB.prepare('UPDATE source_monitors SET enabled=0 WHERE id=?').bind(x.id).run();
      if (!change.meta.changes) return errorResponse('Source not found', 404, headers);
      await audit(env, actor.id, 'disable-source', String(x.id));
      return successResponse({}, undefined, headers);
    }

    if (path === '/api/operations/admin/toggle-source' && request.method === 'POST') {
      const x = await readJson(request);
      if (typeof x.enabled !== 'boolean') return errorResponse('Enabled boolean required', 400, headers);
      const change = await env.DB.prepare('UPDATE source_monitors SET enabled=? WHERE id=?')
        .bind(Number(x.enabled), x.id)
        .run();
      if (!change.meta.changes) return errorResponse('Source not found', 404, headers);
      await audit(env, actor.id, x.enabled ? 'enable-source' : 'disable-source', String(x.id));
      return successResponse({ enabled: x.enabled }, undefined, headers);
    }

    if (path === '/api/operations/admin/candidate/submit' && request.method === 'POST') {
      const x = await readJson(request);
      const sourceId = String(x.sourceId || '').trim();
      const submissionId = String(x.submissionId || '').trim();
      if (!sourceId || !submissionId || !x.draft) {
        return errorResponse('sourceId, submissionId, and draft are required', 400, headers);
      }
      const source = await env.DB.prepare('SELECT id FROM source_monitors WHERE id=?').bind(sourceId).first();
      if (!source) return errorResponse('Source monitor not found', 404, headers);

      const sub = await env.DB.prepare('SELECT id, version, draft_json FROM website_submissions WHERE id=?')
        .bind(submissionId)
        .first<{ id: string; version: number; draft_json: string }>();
      if (!sub) return errorResponse('Target submission not found', 404, headers);

      let validatedDraft: WebsiteDraft;
      try {
        validatedDraft = validateWebsiteDraft(x.draft);
      } catch (err) {
        return errorResponse(err instanceof Error ? err.message : 'Invalid candidate draft', 400, headers);
      }

      let currentDraft: WebsiteDraft = emptyWebsiteDraft();
      try {
        currentDraft = JSON.parse(sub.draft_json) as WebsiteDraft;
      } catch {
        currentDraft = emptyWebsiteDraft();
      }

      const diff = computeCandidateDiff(currentDraft, validatedDraft);
      if (diff.changes.length === 0) {
        return successResponse({ inserted: false, reason: 'no_changes' }, undefined, headers);
      }

      const candidateId = crypto.randomUUID();
      const now = new Date().toISOString();
      const res = await env.DB.prepare(
        `INSERT OR IGNORE INTO source_candidates (id, source_id, submission_id, base_version, payload_json, diff_summary_json, risk_flags_json, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
      )
        .bind(
          candidateId,
          sourceId,
          submissionId,
          sub.version,
          JSON.stringify(validatedDraft),
          JSON.stringify(diff),
          JSON.stringify(diff.riskFlags),
          now,
        )
        .run();

      const inserted = Number(res.meta.changes || 0) > 0;
      if (inserted) {
        await audit(env, actor.id, 'submit-sync-candidate', candidateId);
      }
      return successResponse(
        { inserted, candidateId: inserted ? candidateId : null, riskFlags: diff.riskFlags },
        undefined,
        headers,
      );
    }

    return errorResponse('Not found', 404, headers);
  } catch (e) {
    console.error('Operations failed:', e instanceof Error ? e.name : 'unknown');
    if (path.includes('fx')) {
      console.error('FX provider diagnostic:', e instanceof Error ? e.message : 'unknown');
      return errorResponse(
        'FX provider or synchronized snapshot unavailable; previous valid rates retained',
        503,
        headers,
      );
    }
    return errorResponse(
      'Operation failed or candidate version changed; previous published data retained',
      409,
      headers,
    );
  }
}
