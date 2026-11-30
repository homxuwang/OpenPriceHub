import type { Env } from '../../shared/types';
import { publicHttps } from '../../shared/websiteSubmission';
import { administrator, audit, digest, readJson } from '../services/auth';
import { sendNotification } from '../services/notifications';
import { verifyTurnstile } from '../services/turnstile';
import { errorResponse, successResponse } from '../utils/response';

export const FEEDBACK_TYPES = ['missing_vendor', 'price_error', 'feature_request', 'other'] as const;
export const FEEDBACK_STATUSES = ['open', 'reviewed', 'resolved', 'closed'] as const;
export const DEFAULT_FEEDBACK_EMAIL = 'Dogepowerful@gmail.com';

const TYPE_LABELS: Record<(typeof FEEDBACK_TYPES)[number], string> = {
  missing_vendor: 'Missing Official Channel / 缺少官方渠道',
  price_error: 'Price Correction / 价格纠错',
  feature_request: 'Feature Request / 功能建议',
  other: 'Other Feedback / 其他反馈',
};

async function checkFeedbackRateLimit(request: Request, env: Env): Promise<boolean> {
  const ip = request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || 'anonymous';
  const bucket = 'feedback:' + (await digest(ip)).slice(0, 24);
  const now = new Date();
  const nowIso = now.toISOString();
  const expiresIso = new Date(now.getTime() + 3600000).toISOString();

  await env.DB.prepare('DELETE FROM auth_limits WHERE expires_at <= ?').bind(nowIso).run();
  const existing = await env.DB.prepare('SELECT count, expires_at FROM auth_limits WHERE bucket = ?')
    .bind(bucket)
    .first<{ count: number; expires_at: string }>();

  if (existing && existing.count >= 5) return false;
  if (existing) {
    await env.DB.prepare('UPDATE auth_limits SET count = count + 1 WHERE bucket = ?').bind(bucket).run();
  } else {
    await env.DB.prepare('INSERT INTO auth_limits(bucket, count, expires_at) VALUES(?, 1, ?)')
      .bind(bucket, expiresIso)
      .run();
  }
  return true;
}

export async function handleFeedback(
  request: Request,
  env: Env,
  headers: Record<string, string>,
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  const path = new URL(request.url).pathname;

  if (path === '/api/feedback' && request.method === 'POST') {
    try {
      const body = await readJson(request);
      const turnstile = await verifyTurnstile(
        body.turnstileToken,
        request.headers.get('CF-Connecting-IP'),
        env,
        fetcher,
      );
      if (!turnstile.ok) {
        return errorResponse(turnstile.error || 'Human verification failed', 403, headers);
      }

      const allowed = await checkFeedbackRateLimit(request, env);
      if (!allowed) {
        return errorResponse('Too many feedback submissions; please try again later.', 429, headers);
      }

      const type = String(body.type || '').trim() as (typeof FEEDBACK_TYPES)[number];
      if (!FEEDBACK_TYPES.includes(type)) {
        return errorResponse('Invalid feedback type', 400, headers);
      }

      const title = String(body.title || '').trim();
      const message = String(body.message || '').trim();
      if (title.length < 2 || title.length > 120) {
        return errorResponse('Title must be between 2 and 120 characters', 400, headers);
      }
      if (message.length < 5 || message.length > 2000) {
        return errorResponse('Message must be between 5 and 2000 characters', 400, headers);
      }

      let referenceUrl = '';
      if (typeof body.referenceUrl === 'string' && body.referenceUrl.trim()) {
        referenceUrl = publicHttps(body.referenceUrl, 'reference URL');
      }

      let contactEmail = '';
      if (typeof body.contactEmail === 'string' && body.contactEmail.trim()) {
        const candidate = body.contactEmail.trim();
        if (candidate.length > 200 || !/^\S+@\S+\.\S+$/.test(candidate)) {
          return errorResponse('Invalid contact email', 400, headers);
        }
        contactEmail = candidate;
      }

      const id = 'fb-' + crypto.randomUUID().slice(0, 12);
      const now = new Date().toISOString();
      const recipient = (env.FEEDBACK_TO_EMAIL || DEFAULT_FEEDBACK_EMAIL).trim();

      const notifyResult = await sendNotification(
        env,
        {
          to: recipient,
          eventType: 'user_feedback',
          targetId: id,
          subject: `[OpenPriceHub 反馈] [${TYPE_LABELS[type]}] ${title}`,
          text: [
            `Feedback ID: ${id}`,
            `Category: ${TYPE_LABELS[type]}`,
            `Title: ${title}`,
            referenceUrl ? `Reference URL: ${referenceUrl}` : '',
            contactEmail ? `Reply Email: ${contactEmail}` : 'Reply Email: (not provided)',
            '',
            'Details:',
            message,
            '',
            `Submitted at: ${now}`,
          ]
            .filter((line, idx, arr) => line !== '' || (idx > 0 && arr[idx - 1] !== ''))
            .join('\n'),
        },
        fetcher,
      );

      const emailStatus =
        notifyResult.status === 'sent'
          ? 'sent'
          : notifyResult.status === 'failed'
            ? 'failed'
            : 'stored_only';

      await env.DB.prepare(
        `INSERT INTO user_feedback (id, type, title, message, reference_url, contact_email, status, admin_notes, email_status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'open', '', ?, ?)`,
      )
        .bind(id, type, title, message, referenceUrl, contactEmail, emailStatus, now)
        .run();

      return successResponse(
        {
          id,
          emailStatus,
          fallbackEmail: recipient,
        },
        undefined,
        headers,
      );
    } catch (e) {
      return errorResponse(e instanceof Error ? e.message : 'Invalid feedback payload', 400, headers);
    }
  }

  const actor = await administrator(request, env);
  if (!actor) return errorResponse('Administrator required', 401, headers);

  if (path === '/api/feedback/admin' && request.method === 'GET') {
    const rows = (
      await env.DB.prepare(
        'SELECT id, type, title, message, reference_url, contact_email, status, admin_notes, email_status, created_at FROM user_feedback ORDER BY created_at DESC LIMIT 100',
      ).all()
    ).results;
    return successResponse({ feedback: rows }, undefined, { ...headers, 'Cache-Control': 'no-store' });
  }

  const match = path.match(/^\/api\/feedback\/admin\/([a-zA-Z0-9_-]+)$/);
  if (match && request.method === 'PUT') {
    const body = await readJson(request);
    const status = String(body.status || '').trim() as (typeof FEEDBACK_STATUSES)[number];
    if (!FEEDBACK_STATUSES.includes(status)) {
      return errorResponse('Invalid status', 400, headers);
    }
    const adminNotes = String(body.adminNotes || '').trim().slice(0, 1000);
    const change = await env.DB.prepare('UPDATE user_feedback SET status = ?, admin_notes = ? WHERE id = ?')
      .bind(status, adminNotes, match[1])
      .run();
    if (!change.meta.changes) return errorResponse('Feedback not found', 404, headers);
    await audit(env, actor.id, `feedback-${status}`, match[1]);
    return successResponse({ id: match[1], status }, undefined, headers);
  }

  return errorResponse('Not found', 404, headers);
}
