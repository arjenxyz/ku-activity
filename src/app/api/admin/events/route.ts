import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/require-role';
import { getDb, isUuid } from '@/lib/data/db';
import { dataErrorResponse, demoForbidden, isLegacyDemo, toDataErrorCode } from '@/lib/data/errors';
import { getEventByIdOrSlug, listVisibleEvents } from '@/lib/data/events-read';
import {
  deleteEvent,
  isEventStatus,
  saveEvent,
  setEventStatus,
  toSavePayload,
  type AdminEventBody,
} from '@/lib/data/events-write';
import { isDeleteChallengeConfigured, verifyDeleteChallenge } from '@/lib/events/delete-challenge';
import { logServerError } from '@/lib/safe-api-error';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

const HAS_PAYMENTS_MESSAGE =
  'Bu etkinlikte ödeme alınmış, silinemez. Bunun yerine durumunu "Tamamlandı" yapabilirsin.';

async function readBody<T>(request: Request): Promise<T | null> {
  return (await request.json().catch(() => null)) as T | null;
}

function badRequest(error: string) {
  return NextResponse.json({ error }, { status: 400 });
}

/** Every event including drafts (admin RLS). */
export async function GET() {
  const auth = await requireRole(['admin']);
  if (!auth.ok) return auth.response;

  try {
    const db = await getDb();
    const events = await listVisibleEvents(db);
    return NextResponse.json({ events }, { headers: NO_STORE });
  } catch (error) {
    return dataErrorResponse(error, 'Etkinlikler yüklenemedi');
  }
}

export async function POST(request: Request) {
  const auth = await requireRole(['admin']);
  if (!auth.ok) return auth.response;

  const body = await readBody<AdminEventBody>(request);
  if (!body || typeof body !== 'object') return badRequest('Geçersiz istek');
  const checked = toSavePayload(body);
  if (!checked.ok) return badRequest(checked.error);
  if (isLegacyDemo(auth.user)) return demoForbidden();

  try {
    const db = await getDb();
    const saved = await saveEvent(db, null, body);
    if (!saved.ok) return badRequest(saved.error);
    const event = await getEventByIdOrSlug(db, saved.value.id);
    return NextResponse.json({ event }, { status: 201 });
  } catch (error) {
    return dataErrorResponse(error, 'Oluşturulamadı');
  }
}

export async function PATCH(request: Request) {
  const auth = await requireRole(['admin']);
  if (!auth.ok) return auth.response;

  const body = await readBody<AdminEventBody>(request);
  const key = typeof body?.id === 'string' ? body.id.trim() : '';
  if (!body || !key) return badRequest('id gerekli');

  // Status-only shortcut (dropdown on cards)
  const onlyStatus =
    body.status !== undefined &&
    body.title === undefined &&
    body.location === undefined &&
    body.startsAtIso === undefined;
  if (onlyStatus && !isEventStatus(body.status)) return badRequest('Geçersiz durum');
  if (!onlyStatus) {
    const checked = toSavePayload(body);
    if (!checked.ok) return badRequest(checked.error);
  }
  if (isLegacyDemo(auth.user)) return demoForbidden();

  try {
    const db = await getDb();
    const id = isUuid(key) ? key : (await getEventByIdOrSlug(db, key))?.id;
    if (!id) return NextResponse.json({ error: 'Etkinlik bulunamadı' }, { status: 404 });

    if (onlyStatus && isEventStatus(body.status)) {
      const updated = await setEventStatus(db, id, body.status);
      if (!updated) return NextResponse.json({ error: 'Etkinlik bulunamadı' }, { status: 404 });
    } else {
      const saved = await saveEvent(db, id, body);
      if (!saved.ok) return badRequest(saved.error);
    }
    const event = await getEventByIdOrSlug(db, id);
    return NextResponse.json({ event });
  } catch (error) {
    return dataErrorResponse(error, 'Güncellenemedi');
  }
}

export async function DELETE(request: Request) {
  const auth = await requireRole(['admin']);
  if (!auth.ok) return auth.response;

  const body = await readBody<{ id?: unknown; confirmCode?: unknown; challenge?: unknown }>(request);
  const id = typeof body?.id === 'string' ? body.id.trim() : '';
  if (!id) return badRequest('id gerekli');
  if (!isUuid(id)) return badRequest('Geçersiz etkinlik');

  const confirmCode = typeof body?.confirmCode === 'string' ? body.confirmCode.trim() : '';
  if (!/^\d{6}$/.test(confirmCode)) return badRequest('6 haneli onay kodu gerekli');
  const challenge = typeof body?.challenge === 'string' ? body.challenge : '';
  if (!challenge) return badRequest('Onay kodu geçersiz veya süresi dolmuş');

  if (!isDeleteChallengeConfigured()) {
    logServerError('events.delete', new Error('EVENT_DELETE_SECRET is not set'));
    return NextResponse.json({ error: 'Silme onayı sunucuda yapılandırılmamış' }, { status: 500 });
  }
  const check = verifyDeleteChallenge(id, confirmCode, challenge);
  if (check !== 'ok') {
    return badRequest(
      check === 'expired' ? 'Onay kodunun süresi doldu, yeni kod iste' : 'Onay kodu geçersiz veya süresi dolmuş'
    );
  }
  if (isLegacyDemo(auth.user)) return demoForbidden();

  try {
    const db = await getDb();
    await deleteEvent(db, id);
    return NextResponse.json({ ok: true, eventId: id });
  } catch (error) {
    if (toDataErrorCode(error) === 'HAS_PAYMENTS') {
      return NextResponse.json({ error: HAS_PAYMENTS_MESSAGE, code: 'HAS_PAYMENTS' }, { status: 409 });
    }
    return dataErrorResponse(error, 'Silinemedi');
  }
}
