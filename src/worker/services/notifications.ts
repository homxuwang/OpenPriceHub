import type { Env } from '../../shared/types';
import { digest } from './auth';

export type NotificationEventType =
  | 'submission_approved'
  | 'submission_changes_requested'
  | 'submission_rejected'
  | 'domain_expiring_soon'
  | 'user_feedback';

export interface NotificationInput {
  to: string;
  eventType: NotificationEventType;
  targetId: string;
  subject: string;
  text: string;
}

export interface NotificationResult {
  status: 'sent' | 'skipped_unconfigured' | 'failed';
  error?: string;
}

/**
 * Sends transactional email notifications via Resend's free-tier HTTP API when configured.
 * Never stores raw email addresses in notification_logs (hashes recipient with SHA-256)
 * and never throws so primary review/publish transactions cannot be disrupted.
 */
export async function sendNotification(
  env: Env,
  input: NotificationInput,
  fetcher: typeof fetch = fetch,
): Promise<NotificationResult> {
  const email = input.to.trim().toLowerCase();
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
    return { status: 'skipped_unconfigured', error: 'Invalid recipient' };
  }

  const recipientHash = await digest(email);
  const now = new Date().toISOString();
  const apiKey = env.RESEND_API_KEY?.trim();
  const from = env.NOTIFY_FROM_EMAIL?.trim();

  const recordLog = async (status: NotificationResult['status'], error: string | null) => {
    try {
      await env.DB.prepare(
        'INSERT INTO notification_logs(id,recipient_hash,event_type,target_id,provider,status,error,created_at) VALUES(?,?,?,?,?,?,?,?)',
      )
        .bind(crypto.randomUUID(), recipientHash, input.eventType, input.targetId, 'resend', status, error, now)
        .run();
    } catch {
      // Migration 0008 may not be applied yet in minimal test harnesses; never break caller.
    }
  };

  if (!apiKey || !from) {
    await recordLog('skipped_unconfigured', null);
    return { status: 'skipped_unconfigured' };
  }

  try {
    const res = await fetcher('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [email],
        subject: input.subject,
        text: input.text,
      }),
      signal: AbortSignal.timeout(10000),
      redirect: 'manual',
    });

    if (!res.ok) {
      const errMsg = `Resend HTTP ${res.status}`;
      await recordLog('failed', errMsg);
      return { status: 'failed', error: errMsg };
    }

    await recordLog('sent', null);
    return { status: 'sent' };
  } catch (e) {
    const errMsg = e instanceof Error ? e.message.slice(0, 180) : 'Notification delivery failed';
    await recordLog('failed', errMsg);
    return { status: 'failed', error: errMsg };
  }
}

/**
 * Checks for verified domain claims expiring within 5 days and sends one reminder per claim window.
 */
export async function notifyExpiringDomains(env: Env, fetcher: typeof fetch = fetch): Promise<number> {
  const now = Date.now();
  const inFiveDays = new Date(now + 5 * 86400000).toISOString();
  const nowIso = new Date(now).toISOString();
  const sevenDaysAgo = new Date(now - 7 * 86400000).toISOString();

  let sentCount = 0;
  try {
    const claims = (
      await env.DB.prepare(
        `SELECT d.id, d.hostname, d.expires_at, u.email
         FROM domain_claims d
         JOIN users u ON u.id = d.user_id
         WHERE d.verified_at IS NOT NULL
           AND d.expires_at > ?
           AND d.expires_at <= ?
           AND u.disabled = 0
         LIMIT 20`,
      )
        .bind(nowIso, inFiveDays)
        .all<{ id: string; hostname: string; expires_at: string; email: string }>()
    ).results;

    for (const c of claims) {
      const already = await env.DB.prepare(
        `SELECT id FROM notification_logs
         WHERE event_type = 'domain_expiring_soon'
           AND target_id = ?
           AND status = 'sent'
           AND created_at > ?
         LIMIT 1`,
      )
        .bind(c.id, sevenDaysAgo)
        .first();
      if (already) continue;

      const result = await sendNotification(
        env,
        {
          to: c.email,
          eventType: 'domain_expiring_soon',
          targetId: c.id,
          subject: `[OpenPriceHub] Domain verification expiring soon: ${c.hostname}`,
          text: [
            `Your DNS TXT domain verification for ${c.hostname} will expire on ${c.expires_at}.`,
            'To keep self-service pricing updates active, sign in to your OpenPriceHub account and re-verify DNS.',
          ].join('\n\n'),
        },
        fetcher,
      );
      if (result.status === 'sent') sentCount += 1;
    }
  } catch {
    // Non-fatal in scheduled run.
  }
  return sentCount;
}
