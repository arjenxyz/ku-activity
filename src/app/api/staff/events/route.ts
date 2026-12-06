import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/require-role';
import { dataErrorResponse } from '@/lib/data/errors';
import { getDb, isUuid } from '@/lib/data/db';
import { getEventByIdOrSlug, listVisibleEvents } from '@/lib/data/events-read';
import {
  isEventStatus,
  toSavePayload,
  type AdminEventBody,
} from '@/lib/data/events-write';
import { slugifyEventId } from '@/lib/events/catalog';
import type { Json } from '@/types/database';

export const dynamic = 'force-dynamic';
const NO_STORE = { 'Cache-Control': 'no-store' };

async function readBody<T>(request: Request): Promise<T | null> {
  return (await request.json().catch(() => null)) as T | null;
}

function badRequest(error: string) {
  return NextResponse.json({ error }, { status: 400 });
}

export async function GET() {
  const auth = await requireRole(['staff']);
  if (!auth.ok) return auth.response;

  try {
    const db = await getDb();
    const { data: ids, error } = await db.rpc('list_my_staff_event_ids');
    if (error) throw error;
    const allowed = new Set((ids ?? []).map((row) => row.event_id));
    const events = (await listVisibleEvents(db)).filter((event) => allowed.has(event.id));
    return NextResponse.json({ events }, { headers: NO_STORE });
  } catch (error) {
    return dataErrorResponse(error, 'Etkinlikler yüklenemedi');
  }
}

export async function POST(request: Request) {
  const auth = await requireRole(['staff']);
  if (!auth.ok) return auth.response;

  const body = await readBody<AdminEventBody>(request);
  if (!body) return badRequest('Geçersiz istek');
  const checked = toSavePayload(body);
  if (!checked.ok) return badRequest(checked.error);

  try {
    const db = await getDb();
    const payload = {
      ...checked.value,
      slug: `${slugifyEventId(checked.value.title)}-${crypto.randomUUID().slice(0, 8)}`,
    } as Json;
    const { data, error } = await db.rpc('staff_save_event', {
      p_event_id: null,
      p_payload: payload,
    });
    if (error) throw error;

    const event = await getEventByIdOrSlug(db, String(data));
    if (!event) return NextResponse.json({ error: 'Etkinlik oluşturuldu ancak okunamadı' }, { status: 500 });
    return NextResponse.json({ event }, { status: 201, headers: NO_STORE });
  } catch (error) {
    return dataErrorResponse(error, 'Etkinlik oluşturulamadı');
  }
}

export async function PATCH(request: Request) {
  const auth = await requireRole(['staff']);
  if (!auth.ok) return auth.response;

  const body = await readBody<AdminEventBody>(request);
  const key = typeof body?.id === 'string' ? body.id.trim() : '';
  if (!body || !key) return badRequest('id gerekli');

  const onlyStatus =
    body.status !== undefined &&
    body.title === undefined &&
    body.location === undefined &&
    body.startsAtIso === undefined;
  if (onlyStatus && !isEventStatus(body.status)) return badRequest('Geçersiz durum');
  const checked = onlyStatus ? null : toSavePayload(body);
  if (checked && !checked.ok) return badRequest(checked.error);

  try {
    const db = await getDb();
    const id = isUuid(key) ? key : (await getEventByIdOrSlug(db, key))?.id;
    if (!id) return NextResponse.json({ error: 'Etkinlik bulunamadı' }, { status: 404 });

    if (onlyStatus && isEventStatus(body.status)) {
      const { error } = await db.rpc('staff_set_event_status', {
        p_event_id: id,
        p_status: body.status,
      });
      if (error) throw error;
    } else if (checked?.ok) {
      const { error } = await db.rpc('staff_save_event', {
        p_event_id: id,
        p_payload: checked.value as Json,
      });
      if (error) throw error;
    }

    const event = await getEventByIdOrSlug(db, id);
    if (!event) return NextResponse.json({ error: 'Etkinlik bulunamadı' }, { status: 404 });
    return NextResponse.json({ event }, { headers: NO_STORE });
  } catch (error) {
    return dataErrorResponse(error, 'Etkinlik güncellenemedi');
  }
}
