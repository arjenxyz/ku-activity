import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/require-role';
import { sanitizeOptionalText } from '@/lib/api-validation';
import {
  completeCustodyTransfer,
  createCustodyTransfer,
  custodyHeldBy,
  getCustodyByToken,
  listCustody,
  parseCustodyChannel,
  parsePaymentAmount,
  parsePaymentId,
  PAYMENT_LIMITS,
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

export async function GET(request: Request) {
  const auth = await requireRole(['admin', 'staff']);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const rawEventId = searchParams.get('eventId');
  const eventId = rawEventId === null ? undefined : parsePaymentId(rawEventId);
  if (eventId === null) return json({ error: 'Geçersiz etkinlik' }, 400);

  const rawToken = searchParams.get('token');
  if (rawToken !== null) {
    const token = parsePaymentId(rawToken);
    if (!token) return json({ error: 'Geçerli bir devir kodu gerekli' }, 400);
    const transfer = getCustodyByToken(token);
    if (!transfer) return json({ error: 'Bulunamadı' }, 404);
    return json({ transfer });
  }
  return json({
    transfers: listCustody(eventId),
    holders: eventId ? custodyHeldBy(eventId) : [],
  });
}

export async function POST(request: Request) {
  const auth = await requireRole(['admin', 'staff']);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json().catch(() => null)) as {
      action?: unknown;
      eventId?: unknown;
      amount?: unknown;
      channel?: unknown;
      note?: unknown;
      token?: unknown;
    } | null;
    if (!body || typeof body !== 'object') {
      return json({ error: 'Geçersiz istek' }, 400);
    }

    if (body.action === 'create') {
      const eventId = parsePaymentId(body.eventId);
      if (!eventId) return json({ error: 'Geçersiz etkinlik' }, 400);
      const amount = parsePaymentAmount(body.amount);
      if (amount === null) {
        return json({ error: 'Tutar 0’dan büyük ve en fazla 1.000.000 olmalı' }, 400);
      }
      const channel = parseCustodyChannel(body.channel);
      if (!channel) return json({ error: 'Geçersiz kanal' }, 400);
      if (typeof body.note === 'string' && body.note.length > PAYMENT_LIMITS.note) {
        return json({ error: 'Not en fazla 1000 karakter olabilir' }, 400);
      }
      if (body.note != null && typeof body.note !== 'string') {
        return json({ error: 'Geçersiz not' }, 400);
      }
      const note = sanitizeOptionalText(body.note, PAYMENT_LIMITS.note) ?? undefined;

      // Hand-over source comes only from the session.
      const transfer = createCustodyTransfer({
        eventId,
        amount,
        channel,
        fromStaffId: auth.user.userId,
        fromStaffName: auth.user.name,
        note,
      });
      return json({ transfer });
    }

    if (body.action === 'complete') {
      const token = parsePaymentId(body.token);
      if (!token) return json({ error: 'Geçerli bir devir kodu gerekli' }, 400);
      // Receiver identity comes only from the session.
      const transfer = completeCustodyTransfer({
        token,
        toStaffId: auth.user.userId,
        toStaffName: auth.user.name,
      });
      return json({ transfer });
    }

    return json({ error: 'Geçersiz işlem' }, 400);
  } catch (error) {
    return errorResponse(error, 'İşlem başarısız');
  }
}
