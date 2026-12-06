import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/require-role';
import { listRegistrationsForOwner } from '@/lib/demo/registrations-store';
import {
  getParticipant,
  listParticipantsForEvent,
  parsePaymentId,
} from '@/lib/payments/payment-store';
import { apiErrorResponse } from '@/lib/safe-api-error';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

export async function GET(request: Request) {
  const auth = await requireRole(['admin', 'staff', 'student']);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const rawEventId = searchParams.get('eventId');
    const rawRegistrationNo = searchParams.get('registrationNo');
    const eventId = parsePaymentId(rawEventId);
    if (!eventId) return json({ error: 'eventId gerekli' }, 400);

    if (rawRegistrationNo !== null) {
      const registrationNo = parsePaymentId(rawRegistrationNo);
      if (!registrationNo) return json({ error: 'Geçersiz kayıt numarası' }, 400);
      if (auth.user.role === 'student') {
        const owns = listRegistrationsForOwner(auth.user.userId).some(
          (row) =>
            row.eventId === eventId &&
            (row.registrationNo === registrationNo ||
              row.registrationNo === safeDecode(registrationNo))
        );
        if (!owns) return json({ error: 'FORBIDDEN' }, 403);
      }
      const participant = getParticipant(eventId, registrationNo);
      if (!participant) return json({ error: 'Bulunamadı' }, 404);
      return json({ participant });
    }

    // Full participant list (phone, email): admin and staff only.
    if (auth.user.role === 'student') return json({ error: 'FORBIDDEN' }, 403);
    return json({ participants: listParticipantsForEvent(eventId) });
  } catch (error) {
    const response = apiErrorResponse(error, 'Katılımcılar yüklenemedi');
    response.headers.set('Cache-Control', 'no-store');
    return response;
  }
}

function safeDecode(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
