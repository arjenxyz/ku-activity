/**
 * Resend Free günlük kotası (100 e-posta) Supabase Auth e-postalarıyla paylaşılır.
 * `notification_send_budget()` (014_automation.sql) bugünkü (Europe/Istanbul) durumu döndürür.
 */
export type EmailBudget = {
  /** app_settings.resend_daily_budget */
  budget: number;
  /** app_settings.auth_mail_reserve: Supabase Auth e-postalarına bırakılan pay */
  reserve: number;
  /** budget - reserve */
  limit: number;
  sent_today: number;
  remaining: number;
};

function toNumber(value: unknown): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
}

export function parseEmailBudget(raw: unknown): EmailBudget {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    budget: toNumber(o.budget),
    reserve: toNumber(o.reserve),
    limit: toNumber(o.limit),
    sent_today: toNumber(o.sent_today),
    remaining: toNumber(o.remaining),
  };
}

/**
 * Bu çalıştırmada en fazla kaç e-posta alınacağı. Bütçe dolduysa 0: satırlar kuyrukta kalır,
 * ertesi gün `claim_notifications()` önceliğe göre (küçük sayı önce) devam eder.
 */
export function sendLimitFor(requested: number, budget: EmailBudget | null): number {
  const wanted = Math.max(0, Math.floor(requested));
  if (!budget) return wanted;
  return Math.min(wanted, budget.remaining);
}
