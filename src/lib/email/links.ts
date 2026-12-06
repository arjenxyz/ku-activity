import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * E-posta tercih bağlantısı için imzalı jeton: `<profileId>.<imza>`.
 * Veritabanında saklanmaz; EMAIL_LINK_SECRET değişirse eski bağlantılar geçersiz olur.
 * Jeton yalnızca o kişinin bildirim tercihlerini değiştirebilir, başka hiçbir yetki vermez.
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sign(profileId: string, secret: string) {
  return createHmac('sha256', secret)
    .update(`email-preferences:v1:${profileId.toLowerCase()}`)
    .digest('base64url')
    .slice(0, 32);
}

export function createPreferencesToken(profileId: string, secret: string): string {
  if (!UUID_RE.test(profileId)) throw new Error('invalid profile id');
  return `${profileId.toLowerCase()}.${sign(profileId, secret)}`;
}

export function verifyPreferencesToken(token: string | null | undefined, secret: string | null): string | null {
  if (!token || !secret || token.length > 100) return null;
  const [profileId, signature, extra] = token.split('.');
  if (extra !== undefined || !profileId || !signature || !UUID_RE.test(profileId)) return null;
  const expected = Buffer.from(sign(profileId, secret));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return profileId.toLowerCase();
}

export type UnsubscribeCategory = 'reminders' | 'reminder_2h' | 'event_updates' | 'all';

export function isUnsubscribeCategory(value: unknown): value is UnsubscribeCategory {
  return value === 'reminders' || value === 'reminder_2h' || value === 'event_updates' || value === 'all';
}

export function preferencesUrl(baseUrl: string, token: string | null, category?: UnsubscribeCategory) {
  const url = new URL('/eposta-tercihleri', baseUrl);
  if (token) url.searchParams.set('t', token);
  if (category) url.searchParams.set('c', category);
  return url.toString();
}

/** RFC 8058 tek tıkla abonelikten çıkma adresi (List-Unsubscribe başlığı) */
export function oneClickUnsubscribeUrl(baseUrl: string, token: string, category: UnsubscribeCategory) {
  const url = new URL('/api/notifications/unsubscribe', baseUrl);
  url.searchParams.set('t', token);
  url.searchParams.set('c', category);
  return url.toString();
}
