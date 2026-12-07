/**
 * Cloudflare Turnstile sunucu doğrulaması (BOT-01). Ücretsizdir.
 *
 * - Kayıt, giriş, şifre sıfırlama ve doğrulama e-postası akışlarında jetonu Supabase Auth kendisi
 *   doğrular (Dashboard → Authentication → Bot and Abuse Protection). Bu dosya, Supabase Auth'tan
 *   geçmeyen herkese açık sunucu formları içindir (ör. ileride bir başvuru POST rotası).
 * - `TURNSTILE_SECRET_KEY` boşsa doğrulama kapalıdır ve her istek geçer (yerel, CI, anahtarsız deploy).
 * - Cloudflare'e 3 sn içinde ulaşılamazsa istek geçer ama `degraded: true` döner: çağıran taraf
 *   o istek için daha sıkı hız sınırı uygulamalıdır.
 * - Jetonlar tek kullanımlıktır: aynı jetonu hem burada hem Supabase'de doğrulamayın.
 */

export const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
export const TURNSTILE_TIMEOUT_MS = 3000;
/** Cloudflare jetonları en fazla 2048 karakterdir. */
const MAX_TOKEN_LENGTH = 2048;

export type TurnstileResult =
  | { ok: true; skipped?: boolean; degraded?: boolean }
  | { ok: false; reason: 'missing' | 'invalid' };

export function turnstileSecret(env: NodeJS.ProcessEnv = process.env): string {
  return (env.TURNSTILE_SECRET_KEY ?? '').trim();
}

/** Sunucuda doğrulama açık mı (gizli anahtar tanımlı mı)? */
export function turnstileServerEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return turnstileSecret(env).length > 0;
}

/** Tarayıcıdaki pencere açık mı (site anahtarı tanımlı mı)? Sunucuda da okunabilir. */
export function turnstileSiteKey(env: NodeJS.ProcessEnv = process.env): string {
  return (env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '').trim();
}

export function cleanToken(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const token = value.trim();
  if (!token || token.length > MAX_TOKEN_LENGTH) return null;
  return token;
}

type VerifyOptions = {
  remoteIp?: string | null;
  timeoutMs?: number;
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
};

export async function verifyTurnstile(rawToken: unknown, options: VerifyOptions = {}): Promise<TurnstileResult> {
  const env = options.env ?? process.env;
  const secret = turnstileSecret(env);
  if (!secret) return { ok: true, skipped: true };

  const token = cleanToken(rawToken);
  if (!token) return { ok: false, reason: 'missing' };

  const body = new URLSearchParams({ secret, response: token });
  if (options.remoteIp) body.set('remoteip', options.remoteIp);

  const doFetch = options.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? TURNSTILE_TIMEOUT_MS);
  try {
    const response = await doFetch(TURNSTILE_VERIFY_URL, {
      method: 'POST',
      body,
      signal: controller.signal,
      cache: 'no-store',
    });
    // 5xx: Cloudflare tarafında kesinti. İsteği geçir, ama sıkı sınırla.
    if (response.status >= 500) return { ok: true, degraded: true };
    const payload = (await response.json().catch(() => null)) as { success?: unknown } | null;
    if (!payload) return { ok: true, degraded: true };
    return payload.success === true ? { ok: true } : { ok: false, reason: 'invalid' };
  } catch {
    // Zaman aşımı veya ağ hatası: kesinti gibi davran.
    return { ok: true, degraded: true };
  } finally {
    clearTimeout(timer);
  }
}
