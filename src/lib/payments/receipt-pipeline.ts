import 'server-only';
import { randomUUID } from 'node:crypto';
import type { Db } from '@/lib/data/db';
import { DATA_ERROR_STATUS, dataErrorMessage, isLegacyDemo, toDataErrorCode, type DataErrorCode } from '@/lib/data/errors';
import { getEventByIdOrSlug } from '@/lib/data/events-read';
import {
  evaluateReceiptUpload,
  extractReceiptContent,
  scoreReceiptMatch,
  type ReceiptExtractResult,
} from '@/lib/payments/ocr';
import {
  isAllowedReceiptFile,
  RECEIPT_FILE_TYPE_ERROR,
  resolveVerifiedReceiptMime,
} from '@/lib/payments/receipt-file';
import type { ExtractMethod, MatchConfidence } from '@/lib/payments/types';
import { logServerError } from '@/lib/safe-api-error';
import { createAdminClient } from '@/utils/supabase/admin';

/** Private storage bucket created by migration 009. */
export const RECEIPT_BUCKET = 'receipts';
/** Largest upload accepted from the browser (spec revision 3). */
export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024;
/** Bucket `file_size_limit` (migration 009). Images shrink below it; a larger PDF cannot be stored. */
export const RECEIPT_STORED_MAX_BYTES = 4 * 1024 * 1024;
/** Longest image side kept in storage (Supabase Free has 1 GB in total). OCR still reads the original. */
export const RECEIPT_IMAGE_MAX_SIDE = 1600;
export const RECEIPT_IMAGE_QUALITY = 80;
/** OCR is advisory; past this the admin reviews the file visually (spec revision 3: 45 s). */
export const RECEIPT_EXTRACT_TIMEOUT_MS = 45_000;
export const RECEIPT_RAW_TEXT_MAX = 5_000;
export const RECEIPT_FILE_NAME_MAX = 120;
/** Signed receipt links live this long. */
export const RECEIPT_SIGNED_URL_SECONDS = 60;

export type ReceiptUploadInput = { db: Db; userId: string; eventId: string; registrationNo: string; file: File };
export type ReceiptUploadResult =
  | {
      ok: true;
      claimId: string;
      confidence: MatchConfidence;
      codeMatched: boolean;
      amountMatched: boolean;
      ibanMatched: boolean;
      extractMethod: ExtractMethod;
      /** Bytes written to storage after re-encoding (also in storage.objects.metadata.size). */
      storedBytes: number;
    }
  | { ok: false; status: number; error: string; code?: string; confidence?: MatchConfidence; extractMethod?: ExtractMethod };

type StorageRemover = { storage: { from(bucket: string): { remove(paths: string[]): Promise<{ error: unknown }> } } };

/** Seams for tests. Production code calls processReceiptUpload(input) without them. */
export type ReceiptPipelineDeps = {
  extract?: (buffer: Buffer, mime: string) => Promise<ReceiptExtractResult>;
  extractTimeoutMs?: number;
  adminClient?: () => StorageRemover;
  newId?: () => string;
};

const EXT_BY_MIME: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const EMPTY_EXTRACT: ReceiptExtractResult = { text: '', method: 'empty', pageCount: 0 };

function fail(status: number, error: string, code?: string): ReceiptUploadResult {
  return code ? { ok: false, status, error, code } : { ok: false, status, error };
}

function failCode(code: DataErrorCode): ReceiptUploadResult {
  return fail(DATA_ERROR_STATUS[code], dataErrorMessage(code), code);
}

/** Map an RPC / storage error to a result; unknown errors are logged and become 500. */
function failFrom(error: unknown, fallback: string): ReceiptUploadResult {
  const code = toDataErrorCode(error);
  if (code) return failCode(code);
  logServerError('receipt-pipeline', error);
  return fail(500, fallback);
}

/** Storage object path: `<userId>/<registrationId>/<uuid>.<ext>`. The user's file name is never used here. */
export function receiptObjectPath(userId: string, registrationId: string, mime: string, id: string): string {
  const ext = EXT_BY_MIME[mime];
  if (!ext) throw new Error('unsupported receipt mime');
  return `${userId}/${registrationId}/${id}.${ext}`;
}

/** Display-only file name: control characters removed, trimmed, at most 120 characters. */
export function sanitizeReceiptFileName(name: string | null | undefined): string {
  const cleaned = (name ?? '')
    .replace(/[\t\n\r\f\v]+/g, ' ')
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, RECEIPT_FILE_NAME_MAX).trim() || 'dekont';
}

export function truncateRawText(text: string | null | undefined): string {
  return (text ?? '').slice(0, RECEIPT_RAW_TEXT_MAX);
}

/** Run the extractor; on timeout or error fall back to `empty` so an admin reviews visually. */
export function extractWithTimeout(
  extract: (buffer: Buffer, mime: string) => Promise<ReceiptExtractResult>,
  buffer: Buffer,
  mime: string,
  ms: number
): Promise<ReceiptExtractResult> {
  return new Promise((resolve) => {
    let done = false;
    const finish = (value: ReceiptExtractResult) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => finish(EMPTY_EXTRACT), ms);
    extract(buffer, mime).then(finish, () => finish(EMPTY_EXTRACT));
  });
}

/**
 * Prepare the file for storage. Images are re-encoded, which drops EXIF/GPS and all other metadata
 * (sharp keeps none unless asked); `rotate()` applies the EXIF orientation first. They are also
 * downscaled to at most 1600 px on the long side at quality 80, and PNG becomes JPEG, to save the
 * free 1 GB of storage. WebP stays WebP. PDFs are kept as they are.
 */
export async function prepareReceiptForStorage(
  buffer: Buffer,
  mime: string
): Promise<{ body: Buffer; mime: string }> {
  if (mime === 'application/pdf') return { body: buffer, mime };
  const sharp = (await import('sharp')).default;
  const pipeline = sharp(buffer, { failOn: 'error' })
    .rotate()
    .resize({ width: RECEIPT_IMAGE_MAX_SIDE, height: RECEIPT_IMAGE_MAX_SIDE, fit: 'inside', withoutEnlargement: true });
  switch (mime) {
    case 'image/jpeg':
    case 'image/png':
      return {
        body: await pipeline.flatten({ background: '#ffffff' }).jpeg({ quality: RECEIPT_IMAGE_QUALITY, mozjpeg: true }).toBuffer(),
        mime: 'image/jpeg',
      };
    case 'image/webp':
      return { body: await pipeline.webp({ quality: RECEIPT_IMAGE_QUALITY }).toBuffer(), mime: 'image/webp' };
    default:
      throw new Error('unsupported receipt mime');
  }
}

type PaymentRow = { id: string; status: string; amount_due: number | string; payment_code: string };
type RegistrationRow = {
  id: string;
  registration_no: string;
  status: string;
  payments: PaymentRow | PaymentRow[] | null;
};

/**
 * Validate, OCR-score, store and submit a bank receipt for the caller's own registration.
 * OCR is advisory only: the claim always waits for an admin (`awaiting_review`).
 */
export async function processReceiptUpload(
  input: ReceiptUploadInput,
  deps: ReceiptPipelineDeps = {}
): Promise<ReceiptUploadResult> {
  const { db, userId, file } = input;
  const eventKey = (input.eventId ?? '').trim();
  const registrationNo = (input.registrationNo ?? '').trim();

  if (!userId || isLegacyDemo({ userId })) {
    return fail(403, 'Demo oturumunda bu işlem yapılamaz');
  }
  if (!eventKey || !registrationNo) return fail(400, 'Eksik veya geçersiz alan');

  // 1. Name / type / size.
  if (!file || typeof file.arrayBuffer !== 'function') return fail(400, 'Dekont dosyası gerekli');
  if (!isAllowedReceiptFile(file)) return fail(400, RECEIPT_FILE_TYPE_ERROR);
  if (file.size <= 0) return fail(400, 'Dekont dosyası boş');
  if (file.size > RECEIPT_MAX_BYTES) return fail(400, 'Dosya en fazla 5 MB olabilir');

  // 2. Bytes + magic bytes.
  const original = Buffer.from(await file.arrayBuffer());
  const mime = resolveVerifiedReceiptMime(file, original);
  if (!mime || !EXT_BY_MIME[mime]) return fail(400, RECEIPT_FILE_TYPE_ERROR);
  if (mime === 'application/pdf' && original.length > RECEIPT_STORED_MAX_BYTES) {
    return fail(400, 'PDF dekont en fazla 4 MB olabilir. Daha küçük bir PDF veya ekran görüntüsü yükleyin.');
  }

  // 3. Registration + payment (RLS limits rows to what the caller may read; profile_id pins ownership).
  let registration: RegistrationRow | null;
  let expectedIban: string | null;
  try {
    const event = await getEventByIdOrSlug(db, eventKey);
    if (!event) return fail(404, 'Etkinlik bulunamadı', 'NOT_FOUND');
    expectedIban = event.planning?.pricing?.paymentIban || null;

    const { data, error } = await db
      .from('event_registrations')
      .select('id, registration_no, status, payments(id, status, amount_due, payment_code)')
      .eq('event_id', event.id)
      .eq('registration_no', registrationNo)
      .eq('profile_id', userId)
      .maybeSingle();
    if (error) throw error;
    registration = (data as unknown as RegistrationRow | null) ?? null;
  } catch (error) {
    return failFrom(error, 'Kayıt okunamadı');
  }
  if (!registration) return fail(404, 'Katılımcı bulunamadı', 'NOT_FOUND');
  if (registration.status === 'cancelled') return failCode('REGISTRATION_CANCELLED');
  const payment = Array.isArray(registration.payments) ? registration.payments[0] : registration.payments;
  if (!payment) return fail(404, 'Ödeme kaydı bulunamadı', 'NOT_FOUND');

  // 4. Pre-checks so a useless upload never reaches OCR or storage (the RPC checks again under lock).
  if (payment.status === 'claimed') return failCode('CLAIM_OPEN');
  if (payment.status !== 'pending' && payment.status !== 'rejected') return failCode('ALREADY_PAID');
  try {
    const { data: open, error } = await db
      .from('payment_claims')
      .select('id')
      .eq('payment_id', payment.id)
      .eq('status', 'awaiting_review')
      .limit(1);
    if (error) throw error;
    if (Array.isArray(open) && open.length > 0) return failCode('CLAIM_OPEN');
  } catch (error) {
    return failFrom(error, 'Kayıt okunamadı');
  }

  // 5. Extract + score (advisory).
  const extracted = await extractWithTimeout(
    deps.extract ?? extractReceiptContent,
    original,
    mime,
    deps.extractTimeoutMs ?? RECEIPT_EXTRACT_TIMEOUT_MS
  );
  const amountDue = Number(payment.amount_due);
  const scored = scoreReceiptMatch(extracted.text, {
    expectedPaymentCode: payment.payment_code,
    expectedRegistrationNo: registration.registration_no,
    expectedAmount: Number.isFinite(amountDue) ? amountDue : null,
    expectedIban,
    extractMethod: extracted.method,
  });

  // 6. Gate.
  const gate = evaluateReceiptUpload({
    confidence: scored.confidence,
    text: extracted.text,
    method: extracted.method,
    mime,
    pageCount: extracted.pageCount,
  });
  if (!gate.accept) {
    return { ok: false, status: 422, error: gate.error, confidence: scored.confidence, extractMethod: scored.extractMethod };
  }

  // 7. Strip metadata and shrink, then upload under the caller's folder.
  let stored: { body: Buffer; mime: string };
  try {
    stored = await prepareReceiptForStorage(original, mime);
  } catch {
    return fail(400, 'Görsel işlenemedi. Farklı bir foto veya PDF yükleyin.');
  }
  if (stored.body.length > RECEIPT_STORED_MAX_BYTES) return fail(400, 'Dosya en fazla 4 MB olabilir');

  const objectPath = receiptObjectPath(userId, registration.id, stored.mime, (deps.newId ?? randomUUID)());
  const { error: uploadError } = await db.storage
    .from(RECEIPT_BUCKET)
    .upload(objectPath, stored.body, { contentType: stored.mime, upsert: false, cacheControl: '0' });
  if (uploadError) {
    // Storage RLS refusal (e.g. payment changed meanwhile) → 403; anything else → logged 500.
    const status = (uploadError as { statusCode?: string | number }).statusCode;
    if (String(status) === '403') return failCode('FORBIDDEN');
    return failFrom(uploadError, 'Dekont yüklenemedi');
  }

  // 8. Claim row (never marks paid).
  const { data: claim, error: rpcError } = await db.rpc('submit_payment_claim', {
    p_registration_id: registration.id,
    p_receipt_path: objectPath,
    p_file_name: sanitizeReceiptFileName(file.name),
    p_mime: stored.mime,
    p_ocr: {
      code: scored.code,
      amount: scored.amount,
      iban: scored.iban,
      dateText: scored.dateText,
      rawText: truncateRawText(extracted.text),
    },
    p_code_matched: scored.codeMatched,
    p_amount_matched: scored.amountMatched,
    p_iban_matched: scored.ibanMatched,
    p_confidence: scored.confidence,
    p_extract_method: scored.extractMethod,
  });
  const claimId = (claim as { id?: unknown } | null)?.id;
  if (rpcError || typeof claimId !== 'string') {
    // Students cannot delete from the bucket; the service role removes the orphan object.
    try {
      const admin = (deps.adminClient ?? (createAdminClient as unknown as () => StorageRemover))();
      const { error: removeError } = await admin.storage.from(RECEIPT_BUCKET).remove([objectPath]);
      if (removeError) logServerError('receipt-pipeline:cleanup', removeError);
    } catch (cleanupError) {
      logServerError('receipt-pipeline:cleanup', cleanupError);
    }
    return failFrom(rpcError ?? new Error('submit_payment_claim returned no row'), 'Yükleme başarısız');
  }

  return {
    ok: true,
    claimId,
    confidence: scored.confidence,
    codeMatched: scored.codeMatched,
    amountMatched: scored.amountMatched,
    ibanMatched: scored.ibanMatched,
    extractMethod: scored.extractMethod,
    storedBytes: stored.body.length,
  };
}
