import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/require-role';
import { getDb } from '@/lib/data/db';
import { demoForbidden, isLegacyDemo, toDataErrorCode } from '@/lib/data/errors';
import {
  listMyRegistrations,
  parseRegistrationBody,
  registerForEvent,
  registrationErrorResponse,
  resolveEventId,
} from '@/lib/data/registrations';
import { presentRegistration } from '@/lib/registrations/present';

const NO_STORE = { 'Cache-Control': 'no-store' };

export async function GET() {
  const auth = await requireRole(['student', 'admin']);
  if (!auth.ok) return auth.response;
  // Legacy cookie demo sessions have no Supabase user: nothing to list.
  if (isLegacyDemo(auth.user)) return NextResponse.json({ registrations: [] }, { headers: NO_STORE });
  try {
    const db = await getDb();
    const registrations = await listMyRegistrations(db, auth.user.userId);
    return NextResponse.json({ registrations }, { headers: NO_STORE });
  } catch (error) {
    return registrationErrorResponse(error, 'Kayıtlar yüklenemedi');
  }
}

export async function POST(request: Request) {
  const auth = await requireRole(['student']);
  if (!auth.ok) return auth.response;

  const parsed = parseRegistrationBody(await request.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  if (isLegacyDemo(auth.user)) return demoForbidden();

  try {
    const db = await getDb();
    const eventUuid = await resolveEventId(db, parsed.input.eventId);
    if (!eventUuid) return NextResponse.json({ error: 'Etkinlik bulunamadı' }, { status: 404 });
    const record = await registerForEvent(db, eventUuid, parsed.input);
    // E-mail (registration_confirmed / payment_due) is queued by the 011 trigger, not here.
    return NextResponse.json({ registration: presentRegistration(record) }, { status: 201 });
  } catch (error) {
    if (toDataErrorCode(error) === 'NOT_FOUND') {
      return NextResponse.json({ error: 'Etkinlik bulunamadı', code: 'NOT_FOUND' }, { status: 404 });
    }
    return registrationErrorResponse(error, 'Kayıt başarısız');
  }
}
