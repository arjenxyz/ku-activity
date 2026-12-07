/**
 * E-posta doğrulama bağlantısının sonucu. `/auth/callback` sonucu bu değerlerden biriyle
 * `/auth/confirmed?status=` sayfasına yollar; sayfa kullanıcıya açıkça ne olduğunu söyler.
 *
 * - `success`: e-posta doğrulandı ve oturum bu tarayıcıda açıldı.
 * - `verified`: e-posta doğrulandı, ama oturum açılamadı (bağlantı kaydın başladığı tarayıcıdan
 *   farklı bir yerde açıldı ya da ikinci kez tıklandı). Kullanıcı şifresiyle giriş yapar.
 * - `expired`: bağlantının süresi dolmuş ya da daha önce kullanılmış.
 * - `invalid`: bağlantı eksik, bozuk ya da tanınmıyor.
 * - `error`: sunucu tarafında beklenmeyen hata.
 */
export type ConfirmStatus = 'success' | 'verified' | 'expired' | 'invalid' | 'error';

export const CONFIRM_STATUSES: ConfirmStatus[] = ['success', 'verified', 'expired', 'invalid', 'error'];

export const CONFIRM_RESULT_PATH = '/auth/confirmed';

export function parseConfirmStatus(value: string | null | undefined): ConfirmStatus | null {
  return CONFIRM_STATUSES.find((s) => s === value) ?? null;
}

/**
 * Supabase'in döndürdüğü hata kodunu (sorgu ya da `#` parçasındaki `error_code`, veya
 * verifyOtp hatasının `code` alanı) sonuca çevirir.
 */
export function statusFromAuthError(code: string | null | undefined, description?: string | null): ConfirmStatus {
  const c = (code ?? '').toLowerCase();
  const d = (description ?? '').toLowerCase();
  if (c === 'otp_expired' || c === 'flow_state_expired' || /expired/.test(d)) return 'expired';
  return 'invalid';
}

export function confirmResultUrl(origin: string, status: ConfirmStatus): URL {
  return new URL(`${CONFIRM_RESULT_PATH}?status=${status}`, origin);
}
