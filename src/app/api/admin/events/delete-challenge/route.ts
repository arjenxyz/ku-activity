import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/require-role';
import { getDb } from '@/lib/data/db';
import { dataErrorResponse } from '@/lib/data/errors';
import { getEventByIdOrSlug } from '@/lib/data/events-read';
import { isDeleteChallengeConfigured, issueDeleteChallenge } from '@/lib/events/delete-challenge';
import { logServerError } from '@/lib/safe-api-error';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

/** Issue a 6-digit delete code plus its signed challenge (stateless; see delete-challenge.ts). */
export async function POST(request: Request) {
  const auth = await requireRole(['admin']);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as { id?: unknown } | null;
  const key = typeof body?.id === 'string' ? body.id.trim() : '';
  if (!key) {
    return NextResponse.json({ error: 'id gerekli' }, { status: 400 });
  }

  try {
    const db = await getDb();
    const event = await getEventByIdOrSlug(db, key);
    if (!event) {
      return NextResponse.json({ error: 'Etkinlik bulunamadı' }, { status: 404 });
    }
    if (!isDeleteChallengeConfigured()) {
      logServerError('events.delete-challenge', new Error('EVENT_DELETE_SECRET is not set'));
      return NextResponse.json({ error: 'Silme onayı sunucuda yapılandırılmamış' }, { status: 500 });
    }
    const { code, challenge } = issueDeleteChallenge(event.id);
    return NextResponse.json({ code, challenge, eventId: event.id }, { headers: NO_STORE });
  } catch (error) {
    return dataErrorResponse(error, 'Onay kodu alınamadı');
  }
}
