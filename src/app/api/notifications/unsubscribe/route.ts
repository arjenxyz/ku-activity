import { NextResponse } from 'next/server';
import { getEmailConfig } from '@/lib/email/config';
import { isUnsubscribeCategory, verifyPreferencesToken } from '@/lib/email/links';
import { patchForCategory, updatePreferences } from '@/lib/email/preferences';

export const dynamic = 'force-dynamic';

/**
 * RFC 8058 tek tıkla abonelikten çıkma (List-Unsubscribe-Post).
 * POST: e-posta istemcisi (Gmail, Apple Mail) çağırır, kategoriyi hemen kapatır.
 * GET: tarayıcıda açılırsa tercih sayfasına yönlendirir; bağlantı tarayıcıları
 * (güvenlik taramaları) GET ile kimseyi listeden çıkaramaz.
 */
function parse(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get('t');
  const category = url.searchParams.get('c');
  const config = getEmailConfig();
  const profileId = verifyPreferencesToken(token, config.linkSecret);
  return { token, category: isUnsubscribeCategory(category) ? category : null, profileId };
}

export async function POST(request: Request) {
  const { profileId, category } = parse(request);
  if (!profileId || !category) {
    return NextResponse.json({ error: 'INVALID_LINK' }, { status: 400 });
  }
  try {
    await updatePreferences(profileId, patchForCategory(category));
  } catch (err) {
    console.error('[notifications/unsubscribe]', err instanceof Error ? err.message : err);
    return NextResponse.json({ error: 'UNAVAILABLE' }, { status: 503 });
  }
  return NextResponse.json({ ok: true });
}

export async function GET(request: Request) {
  const { token, category, profileId } = parse(request);
  const target = new URL('/eposta-tercihleri', request.url);
  if (profileId && token) target.searchParams.set('t', token);
  if (category) target.searchParams.set('c', category);
  return NextResponse.redirect(target, 303);
}
