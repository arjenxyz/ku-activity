/**
 * Bal küpü ve doldurma süresi kontrolleri (BOT-01).
 *
 * - Bal küpü: insanların görmediği gizli bir alan. Doluysa gönderen bir bottur; yanıt başarı gibi
 *   görünür ki bot denemeyi değiştirmesin.
 * - Doldurma süresi: form açıldıktan sonra 3 saniyeden kısa sürede gönderilen istekler reddedilir.
 *   Zaman damgası istemciden gelir; eksikse ya da bozuksa kontrol atlanır (eski sekmeler bozulmasın),
 *   gelecekteki veya çok eski değerler de atlanır. Bu yalnızca basit betikleri eler; asıl koruma
 *   Turnstile ve hız sınırıdır.
 */

export const HONEYPOT_FIELD = 'website';
export const MIN_FILL_MS = 3000;
const MAX_FORM_AGE_MS = 24 * 60 * 60 * 1000;

export function honeypotTripped(value: unknown): boolean {
  return typeof value === 'string' && value.trim() !== '';
}

/** `startedAt`: formun açıldığı an (ms, Date.now()). true: çok hızlı, reddet. */
export function filledTooFast(startedAt: unknown, now: number = Date.now(), minMs: number = MIN_FILL_MS): boolean {
  if (typeof startedAt !== 'number' || !Number.isFinite(startedAt)) return false;
  const elapsed = now - startedAt;
  if (elapsed < 0 || elapsed > MAX_FORM_AGE_MS) return false;
  return elapsed < minMs;
}
