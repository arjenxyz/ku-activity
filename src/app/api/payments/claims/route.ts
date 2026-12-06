import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/require-role';
import { sanitizeOptionalText } from '@/lib/api-validation';
import { listRegistrationsForOwner } from '@/lib/demo/registrations-store';
import { getCatalogEvent } from '@/lib/events/catalog-store';
import {
  evaluateReceiptUpload,
  extractReceiptContent,
  scoreReceiptMatch,
} from '@/lib/payments/ocr';
import {
  cancelClaim,
  createTransferClaim,
  getParticipant,
  listAwaitingClaims,
  listClaims,
  parsePaymentId,
  PAYMENT_LIMITS,
  reviewClaim,
  toStudentClaim,
} from '@/lib/payments/payment-store';
import { apiErrorResponse } from '@/lib/safe-api-error';
import {
  isAllowedReceiptFile,
  RECEIPT_FILE_TYPE_ERROR,
  resolveVerifiedReceiptMime,
} from '@/lib/payments/receipt-file';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MAX_BYTES = 4 * 1024 * 1024;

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

export async function GET(request: Request) {
  const auth = await requireRole(['admin', 'student']);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const rawEventId = searchParams.get('eventId');
  const eventId = rawEventId === null ? undefined : parsePaymentId(rawEventId);
  if (eventId === null) return json({ error: 'Geçersiz etkinlik' }, 400);
  const awaiting = searchParams.get('awaiting') === '1';
  const claims = awaiting
    ? listAwaitingClaims().filter((claim) => (eventId ? claim.eventId === eventId : true))
    : listClaims(eventId);

  if (auth.user.role === 'admin') return json({ claims });

  // Students: only claims for their own registrations, without the receipt image or raw OCR text.
  const own = new Set(
    listRegistrationsForOwner(auth.user.userId).map((row) => `${row.eventId}\u0000${row.registrationNo}`)
  );
  return json({
    claims: claims
      .filter((claim) => own.has(`${claim.eventId}\u0000${claim.registrationNo}`))
      .map(toStudentClaim),
  });
}

export async function POST(request: Request) {
  // Admin may upload on behalf of a participant (AdminParticipantDetail); see PR notes.
  const auth = await requireRole(['student', 'admin']);
  if (!auth.ok) return auth.response;

  try {
    const form = await request.formData();
    const eventId = parsePaymentId(form.get('eventId'));
    const registrationNo = parsePaymentId(form.get('registrationNo'));
    const file = form.get('receipt');

    if (!eventId || !registrationNo) {
      return json({ error: 'Eksik veya geçersiz alan' }, 400);
    }
    const isStudent = auth.user.role === 'student';
    if (isStudent && !ownsRegistration(auth.user.userId, eventId, registrationNo)) {
      return forbidden();
    }
    if (!(file instanceof File)) {
      return json({ error: 'Dekont dosyası gerekli' }, 400);
    }
    if (!isAllowedReceiptFile(file)) {
      return json({ error: RECEIPT_FILE_TYPE_ERROR }, 400);
    }
    if (file.size > MAX_BYTES) {
      return json({ error: 'Dosya en fazla 4 MB olabilir' }, 400);
    }

    const participant = getParticipant(eventId, registrationNo);
    if (!participant) {
      return json({ error: 'Katılımcı bulunamadı' }, 404);
    }

    const event = getCatalogEvent(eventId);
    const expectedIban = event?.planning?.pricing?.paymentIban || null;

    const buffer = Buffer.from(await file.arrayBuffer());
    const mime = resolveVerifiedReceiptMime(file, buffer);
    if (!mime) {
      return json({ error: RECEIPT_FILE_TYPE_ERROR }, 400);
    }
    const extracted = await extractReceiptContent(buffer, mime);
    const scored = scoreReceiptMatch(extracted.text, {
      expectedPaymentCode: participant.paymentCode,
      expectedRegistrationNo: participant.registrationNo,
      expectedAmount: participant.paymentAmount,
      expectedIban,
      extractMethod: extracted.method,
    });

    const gate = evaluateReceiptUpload({
      confidence: scored.confidence,
      text: extracted.text,
      method: extracted.method,
      mime,
      pageCount: extracted.pageCount,
    });
    if (!gate.accept) {
      return json(
        {
          error: gate.error,
          confidence: scored.confidence,
          extractMethod: scored.extractMethod,
        },
        422
      );
    }

    const dataUrl = `data:${mime};base64,${buffer.toString('base64')}`;
    const result = createTransferClaim({
      eventId,
      registrationNo,
      receiptDataUrl: dataUrl,
      receiptFileName: file.name || 'dekont',
      ocr: {
        code: scored.code,
        amount: scored.amount,
        iban: scored.iban,
        dateText: scored.dateText,
        rawText: scored.rawText,
      },
      codeMatched: scored.codeMatched,
      amountMatched: scored.amountMatched,
      ibanMatched: scored.ibanMatched,
      confidence: scored.confidence,
      extractMethod: scored.extractMethod,
    });

    return json(isStudent ? { ...result, claim: toStudentClaim(result.claim) } : result);
  } catch (error) {
    return errorResponse(error, 'Yükleme başarısız');
  }
}

export async function PATCH(request: Request) {
  const auth = await requireRole(['admin', 'student']);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json().catch(() => null)) as {
      claimId?: unknown;
      approve?: unknown;
      cancel?: unknown;
      eventId?: unknown;
      registrationNo?: unknown;
      disclaimerAck?: unknown;
      note?: unknown;
    } | null;
    if (!body || typeof body !== 'object') {
      return json({ error: 'Geçersiz istek' }, 400);
    }

    const claimId = parsePaymentId(body.claimId);
    if (!claimId) {
      return json({ error: 'Geçersiz istek' }, 400);
    }

    if (body.cancel === true) {
      if (auth.user.role !== 'student') return forbidden();
      const eventId = parsePaymentId(body.eventId);
      const registrationNo = parsePaymentId(body.registrationNo);
      if (!eventId || !registrationNo) {
        return json({ error: 'Eksik veya geçersiz alan' }, 400);
      }
      if (!ownsRegistration(auth.user.userId, eventId, registrationNo)) {
        return forbidden();
      }
      const result = cancelClaim({ claimId, eventId, registrationNo });
      return json(result);
    }

    if (typeof body.approve !== 'boolean') {
      return json({ error: 'Geçersiz istek' }, 400);
    }
    if (auth.user.role !== 'admin') return forbidden();

    if (typeof body.note === 'string' && body.note.length > PAYMENT_LIMITS.note) {
      return json({ error: 'Not en fazla 1000 karakter olabilir' }, 400);
    }
    const note = sanitizeOptionalText(body.note, PAYMENT_LIMITS.note) ?? undefined;

    // Reviewer identity comes only from the session.
    const result = reviewClaim({
      claimId,
      approve: body.approve,
      disclaimerAck: body.disclaimerAck === true,
      note,
      reviewerId: auth.user.userId,
      reviewerName: auth.user.name,
    });

    return json(result);
  } catch (error) {
    return errorResponse(error, 'İşlem başarısız');
  }
}
