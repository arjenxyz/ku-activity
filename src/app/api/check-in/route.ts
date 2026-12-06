import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/require-role';
import {
  checkinErrorResponse,
  listAssignedEventKeys,
  parseCheckinInput,
  recordCheckin,
  toCheckinResponse,
} from '@/lib/data/checkin';
import { getDb } from '@/lib/data/db';
import { demoForbidden, isLegacyDemo } from '@/lib/data/errors';
import { getEventByIdOrSlug } from '@/lib/data/events-read';
import { attendanceMessages } from '@/lib/i18n/attendance-messages';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

/**
 * Scan a pass. Staff may only scan events assigned to them; the `record_checkin` RPC enforces this
 * again, records the scanning person and advances check cards atomically.
 */
export async function POST(request: Request) {
  const auth = await requireRole(['staff', 'admin']);
  if (!auth.ok) return auth.response;
  const user = auth.user;

  const body = (await request.json().catch(() => null)) as {
    token?: unknown;
    eventId?: unknown;
    dayId?: unknown;
  } | null;

  const input = parseCheckinInput(typeof body?.token === 'string' ? body.token : '');
  const eventKey = typeof body?.eventId === 'string' ? body.eventId.trim() : '';
  const dayId = typeof body?.dayId === 'string' && body.dayId.trim() ? body.dayId.trim() : null;
  if (!input) {
    return NextResponse.json({ error: attendanceMessages.invalidInput }, { status: 400, headers: NO_STORE });
  }
  if (!eventKey) {
    return NextResponse.json({ error: attendanceMessages.noEvent }, { status: 400, headers: NO_STORE });
  }
  if (isLegacyDemo(user)) return demoForbidden();

  try {
    const db = await getDb();
    if (user.role === 'staff') {
      const assigned = await listAssignedEventKeys(db, user.userId);
      if (!assigned.has(eventKey)) {
        return NextResponse.json({ error: attendanceMessages.notAssigned }, { status: 403, headers: NO_STORE });
      }
    }
    const event = await getEventByIdOrSlug(db, eventKey);
    if (!event) {
      return NextResponse.json({ error: attendanceMessages.eventNotFound }, { status: 404, headers: NO_STORE });
    }
    const result = await recordCheckin(db, { eventId: event.id, input, dayId });
    return NextResponse.json(toCheckinResponse(result, event), { headers: NO_STORE });
  } catch (error) {
    return checkinErrorResponse(error);
  }
}
