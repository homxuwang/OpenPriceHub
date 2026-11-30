import type { Env } from '../../shared/types';

export interface TurnstileResult {
  ok: boolean;
  skipped?: boolean;
  error?: string;
}

/**
 * Verifies a Cloudflare Turnstile token when TURNSTILE_SECRET_KEY is configured.
 * In local development/test environments without a Turnstile secret, verification is skipped cleanly.
 */
export async function verifyTurnstile(
  token: unknown,
  remoteIp: string | null,
  env: Env,
  fetcher: typeof fetch = fetch,
): Promise<TurnstileResult> {
  const secret = env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) {
    return { ok: true, skipped: true };
  }
  if (typeof token !== 'string' || !token.trim() || token.length > 2048) {
    return { ok: false, error: 'Human verification token required' };
  }

  try {
    const form = new URLSearchParams();
    form.set('secret', secret);
    form.set('response', token.trim());
    if (remoteIp) form.set('remoteip', remoteIp);

    const res = await fetcher('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
      signal: AbortSignal.timeout(8000),
      redirect: 'manual',
    });

    if (!res.ok) {
      return { ok: false, error: 'Human verification service unavailable' };
    }
    const body = (await res.json()) as { success?: boolean };
    if (body.success !== true) {
      return { ok: false, error: 'Human verification failed; please retry' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Human verification check failed' };
  }
}
