/**
 * Vercel Cron, cron-job.org ve benzeri harici ping servisleri.
 * Gizli anahtar yalnızca başlıkla kabul edilir (`Authorization: Bearer <CRON_SECRET>`
 * veya `x-vercel-cron-secret`). URL'deki ?secret= erişim loglarına düştüğü için kaldırıldı.
 */
export function authorizeCronRequest(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return process.env.NODE_ENV === 'development';

  const authHeader = request.headers.get('authorization');
  if (authHeader === `Bearer ${secret}`) return true;

  const vercelHeader = request.headers.get('x-vercel-cron-secret');
  if (vercelHeader && vercelHeader === secret) return true;

  return false;
}
