import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/require-role';
import { listRegistrationsForOwner } from '@/lib/demo/registrations-store';
import {
  acceptCashHandoff,
  createCashHandoff,
  getHandoff,
  parsePaymentId,
} from '@/lib/payments/payment-store';
import { apiErrorResponse } from '@/lib/safe-api-error';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

function errorResponse(err: unknown, fallback: string) {
  const response = apiErrorResponse(err, fallback);
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

function forbidden() {
  return json({ error: 'FORBIDDEN' }, 403);
}

function ownsRegistration(userId: string, eventId: string, registrationNo: string) {
  return listRegistrationsForOwner(userId).some(
    (row) => row.eventId === eventId && row.registrationNo === registrationNo
  );
}

export async function POST(request: Request) {
  const auth = await requireRole(['admin', 'staff', 'student']);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json().catch(() => null)) as {
      action?: unknown;
      eventId?: unknown;
      registrationNo?: unknown;
      token?: unknown;
    } | null;
    if (!body || typeof body !== 'object') {
      return json({ error: 'Geçersiz istek' }, 400);
    }

    if (body.action === 'create') {
      // Owning student; admin may also start a hand-off from the participant detail page.
      if (auth.user.role === 'staff') return forbidden();
      const eventId = parsePaymentId(body.eventId);
      const registrationNo = parsePaymentId(body.registrationNo);
      if (!eventId || !registrationNo) {
        return json({ error: 'Eksik veya geçersiz alan' }, 400);
      }
      if (
        auth.user.role === 'student' &&
        !ownsRegistration(auth.user.userId, eventId, registrationNo)
      ) {
        return forbidden();
      }
      const handoff = createCashHandoff(eventId, registrationNo);
      return json({ handoff });
    }

    if (body.action === 'accept') {
      if (auth.user.role === 'student') return forbidden();
      const token = parsePaymentId(body.token);
      if (!token) {
        return json({ error: 'Geçerli bir teslim kodu gerekli' }, 400);
      }
      // Accepter identity comes only from the session.
      const result = acceptCashHandoff({
        token,
        staffId: auth.user.userId,
        staffName: auth.user.name,
      });
      return json(result);
    }

    return json({ error: 'Geçersiz işlem' }, 400);
  } catch (error) {
    return errorResponse(error, 'İşlem başarısız');
  }
}

export async function GET(request: Request) {
  const auth = await requireRole(['admin', 'staff', 'student']);
  if (!auth.ok) return auth.response;

  const token = parsePaymentId(new URL(request.url).searchParams.get('token'));
  if (!token) return json({ error: 'Geçerli bir teslim kodu gerekli' }, 400);
  const handoff = getHandoff(token);

  if (auth.user.role === 'student') {
    // The fee modal polls this to learn when staff accepted the cash. Students see
    // status fields only, and only for a hand-off of their own registration.
    if (!handoff || !ownsRegistration(auth.user.userId, handoff.eventId, handoff.registrationNo)) {
      return handoff ? forbidden() : json({ error: 'Bulunamadı' }, 404);
    }
    return json({
      handoff: {
        consumedAt: handoff.consumedAt,
        expiresAt: handoff.expiresAt,
        amount: handoff.amount,
      },
    });
  }

  if (!handoff) return json({ error: 'Bulunamadı' }, 404);
  return json({ handoff });
}
