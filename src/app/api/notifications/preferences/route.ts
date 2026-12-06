import { NextResponse } from 'next/server';
import { maskEmail, parsePreferencesPatch, readPreferences, updatePreferences } from '@/lib/email/preferences';
import { resolvePreferencesProfile } from '@/lib/email/request-auth';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

function tokenFrom(request: Request) {
  return new URL(request.url).searchParams.get('t');
}

/** GET ?t=<jeton>  → { email, preferences }; jeton yoksa oturum kullanılır */
export async function GET(request: Request) {
  const profileId = await resolvePreferencesProfile(tokenFrom(request));
  if (!profileId) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401, headers: NO_STORE });
  try {
    const result = await readPreferences(profileId);
    if (!result) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404, headers: NO_STORE });
    return NextResponse.json({ email: maskEmail(result.email), preferences: result.preferences }, { headers: NO_STORE });
  } catch (err) {
    console.error('[notifications/preferences]', err instanceof Error ? err.message : err);
    return NextResponse.json({ error: 'UNAVAILABLE' }, { status: 503, headers: NO_STORE });
  }
}

/** POST ?t=<jeton>  body: { reminders_enabled?, reminder_2h_enabled?, event_updates_enabled?, quiet_hours_enabled? } */
export async function POST(request: Request) {
  const profileId = await resolvePreferencesProfile(tokenFrom(request));
  if (!profileId) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401, headers: NO_STORE });
  const patch = parsePreferencesPatch(await request.json().catch(() => null));
  if (!patch) return NextResponse.json({ error: 'INVALID_INPUT' }, { status: 400, headers: NO_STORE });
  try {
    const result = await updatePreferences(profileId, patch);
    if (!result) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404, headers: NO_STORE });
    return NextResponse.json({ email: maskEmail(result.email), preferences: result.preferences }, { headers: NO_STORE });
  } catch (err) {
    console.error('[notifications/preferences]', err instanceof Error ? err.message : err);
    return NextResponse.json({ error: 'UNAVAILABLE' }, { status: 503, headers: NO_STORE });
  }
}
