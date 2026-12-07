import { createHash, timingSafeEqual } from 'node:crypto';

/**
 * Sabit zamanlı karşılaştırma: iki değer önce SHA-256 ile eşit uzunluğa getirilir,
 * sonra `timingSafeEqual` ile karşılaştırılır. Böylece ne içerik ne de uzunluk
 * yanıt süresinden tahmin edilebilir.
 */
export function constantTimeEquals(a: string, b: string): boolean {
  const left = createHash('sha256').update(a, 'utf8').digest();
  const right = createHash('sha256').update(b, 'utf8').digest();
  return timingSafeEqual(left, right) && a.length === b.length;
}

/**
 * Vercel Cron, cron-job.org ve benzeri harici ping servisleri.
 * Gizli anahtar yalnızca başlıkla kabul edilir (`Authorization: Bearer <CRON_SECRET>`
 * veya `x-vercel-cron-secret`). URL'deki ?secret= erişim loglarına düştüğü için kaldırıldı.
 */
export function authorizeCronRequest(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return process.env.NODE_ENV === 'development';

  const authHeader = request.headers.get('authorization');
  if (authHeader !== null && constantTimeEquals(authHeader, `Bearer ${secret}`)) return true;

  const vercelHeader = request.headers.get('x-vercel-cron-secret');
  if (vercelHeader && constantTimeEquals(vercelHeader, secret)) return true;

  return false;
}
