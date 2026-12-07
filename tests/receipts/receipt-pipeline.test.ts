import sharp from 'sharp';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/lib/data/db';
import type { ReceiptExtractResult } from '@/lib/payments/ocr';
import {
  RECEIPT_NOT_RECOGNIZED_ERROR,
} from '@/lib/payments/ocr';
import { RECEIPT_FILE_TYPE_ERROR, resolveVerifiedReceiptMime } from '@/lib/payments/receipt-file';
import {
  extractWithTimeout,
  processReceiptUpload,
  receiptObjectPath,
  sanitizeReceiptFileName,
  truncateRawText,
  type ReceiptPipelineDeps,
} from '@/lib/payments/receipt-pipeline';

const USER = '0b8f4c1e-2d6a-4f3b-9c1e-2d6a4f3b9c1e';
const REG_ID = '5a1d0f3e-9b7c-4e2a-8d6f-1c3b5a7e9d20';
const EVENT_ID = '7e2c9a14-3b5d-4f68-a0c1-e2d4f6a8b0c3';
const NEW_ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const IBAN = 'TR33 0006 1005 1978 6457 8413 26';

vi.mock('@/lib/data/events-read', () => ({
  getEventByIdOrSlug: vi.fn(async (_db: unknown, key: string) =>
    key === 'abana-2027' || key === EVENT_ID
      ? { id: EVENT_ID, slug: 'abana-2027', planning: { pricing: { paymentIban: IBAN } } }
      : null
  ),
}));

const PDF = Buffer.from('%PDF-1.4\n% test receipt\n', 'ascii');
const EXE = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00, 0x04, 0x00]);

type Payment = { id: string; status: string; amount_due: number | string; payment_code: string };

function makeDb(opts: {
  registration?: Record<string, unknown> | null;
  payment?: Partial<Payment> | null;
  openClaims?: unknown[];
  uploadError?: unknown;
  rpc?: { data: unknown; error: unknown };
} = {}) {
  const payment: Payment | null =
    opts.payment === null
      ? null
      : { id: 'pay-1', status: 'pending', amount_due: '450.00', payment_code: 'ABN-K7Q2', ...(opts.payment ?? {}) };
  const registration =
    opts.registration === null
      ? null
      : { id: REG_ID, registration_no: 'ABN-2027-000184', status: 'confirmed', payments: payment, ...(opts.registration ?? {}) };

  const filters: Array<[string, string, unknown]> = [];
  const upload = vi.fn(async (_path: string, _body: Buffer, _opts: Record<string, unknown>) => ({
    data: opts.uploadError ? null : { path: _path },
    error: opts.uploadError ?? null,
  }));
  const rpc = vi.fn(async (_name: string, _args: Record<string, unknown>) =>
    opts.rpc ?? { data: { id: 'claim-1', status: 'awaiting_review' }, error: null }
  );
  const from = vi.fn((table: string) => {
    const q: Record<string, unknown> = {};
    q.select = () => q;
    q.eq = (col: string, val: unknown) => {
      filters.push([table, col, val]);
      return q;
    };
    q.maybeSingle = async () => ({ data: table === 'event_registrations' ? registration : null, error: null });
    q.limit = async () => ({ data: table === 'payment_claims' ? opts.openClaims ?? [] : [], error: null });
    return q;
  });
  const db = { from, rpc, storage: { from: vi.fn(() => ({ upload })) } } as unknown as Db;
  return { db, upload, rpc, from, filters };
}

function file(bytes: Buffer, name: string, type: string) {
  return new File([new Uint8Array(bytes)], name, { type });
}

const bankText = (extra = '') =>
  `HAVALE DEKONTU\nALICI: Buluşuruz\nIBAN: ${IBAN}\nAÇIKLAMA: ABN-K7Q2\nTUTAR: 450,00 TL\n${extra}`;

function deps(over: Partial<ReceiptPipelineDeps> = {}) {
  const remove = vi.fn(async () => ({ error: null }));
  const d: ReceiptPipelineDeps = {
    extract: vi.fn(async (): Promise<ReceiptExtractResult> => ({ text: bankText(), method: 'pdf-text', pageCount: 1 })),
    adminClient: () => ({ storage: { from: () => ({ remove }) } }),
    newId: () => NEW_ID,
    ...over,
  };
  return { d, remove };
}

const input = (db: Db, f: File, extra: Record<string, string> = {}) => ({
  db,
  userId: USER,
  eventId: 'abana-2027',
  registrationNo: 'ABN-2027-000184',
  file: f,
  ...extra,
});

describe('magic-byte validation', () => {
  it('rejects an .exe renamed to .pdf before any database or storage call', async () => {
    const { db, upload, from } = makeDb();
    const { d } = deps();
    const res = await processReceiptUpload(input(db, file(EXE, 'dekont.pdf', 'application/pdf')), d);
    expect(res).toMatchObject({ ok: false, status: 400, error: RECEIPT_FILE_TYPE_ERROR });
    expect(from).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
  });

  it('rejects a PDF disguised as .jpg and accepts real magic bytes', () => {
    expect(resolveVerifiedReceiptMime({ name: 'a.jpg', type: 'image/jpeg' }, PDF)).toBeNull();
    expect(resolveVerifiedReceiptMime({ name: 'a.pdf', type: 'application/pdf' }, PDF)).toBe('application/pdf');
    expect(resolveVerifiedReceiptMime({ name: 'a.pdf', type: 'application/pdf' }, EXE)).toBeNull();
  });

  it('rejects files over 5 MB, PDFs over the 4 MB bucket limit and empty files', async () => {
    const { db, upload } = makeDb();
    const huge = Buffer.concat([PDF, Buffer.alloc(5 * 1024 * 1024)]);
    expect(await processReceiptUpload(input(db, file(huge, 'd.pdf', 'application/pdf')), deps().d)).toMatchObject({
      ok: false,
      status: 400,
      error: 'Dosya en fazla 5 MB olabilir',
    });
    const bigPdf = Buffer.concat([PDF, Buffer.alloc(4 * 1024 * 1024)]);
    expect(await processReceiptUpload(input(db, file(bigPdf, 'd.pdf', 'application/pdf')), deps().d)).toMatchObject({
      ok: false,
      status: 400,
    });
    expect(upload).not.toHaveBeenCalled();
    expect(await processReceiptUpload(input(db, file(Buffer.alloc(0), 'd.pdf', 'application/pdf')), deps().d)).toMatchObject({
      ok: false,
      status: 400,
    });
  });
});

describe('ownership and payment pre-checks', () => {
  it('refuses legacy demo sessions', async () => {
    const { db } = makeDb();
    const res = await processReceiptUpload({ ...input(db, file(PDF, 'd.pdf', 'application/pdf')), userId: 'demo-student' }, deps().d);
    expect(res).toMatchObject({ ok: false, status: 403 });
  });

  it('404 for an unknown event or a registration the caller does not own', async () => {
    const { db } = makeDb({ registration: null });
    expect(await processReceiptUpload(input(db, file(PDF, 'd.pdf', 'application/pdf')), deps().d)).toMatchObject({ status: 404 });
    const other = makeDb();
    expect(
      await processReceiptUpload(input(other.db, file(PDF, 'd.pdf', 'application/pdf'), { eventId: 'nope' }), deps().d)
    ).toMatchObject({ status: 404 });
  });

  it('filters the registration by the caller’s profile id', async () => {
    const { db, filters } = makeDb();
    await processReceiptUpload(input(db, file(PDF, 'd.pdf', 'application/pdf')), deps().d);
    expect(filters).toContainEqual(['event_registrations', 'profile_id', USER]);
    expect(filters).toContainEqual(['event_registrations', 'event_id', EVENT_ID]);
  });

  it.each([
    ['paid', 'ALREADY_PAID', 'Ödeme zaten tamamlanmış.'],
    ['waived', 'ALREADY_PAID', 'Ödeme zaten tamamlanmış.'],
    ['claimed', 'CLAIM_OPEN', 'Zaten incelemede bir dekont var.'],
  ])('409 when payment is %s, without OCR or upload', async (status, code, message) => {
    const { db, upload } = makeDb({ payment: { status } });
    const { d } = deps();
    const res = await processReceiptUpload(input(db, file(PDF, 'd.pdf', 'application/pdf')), d);
    expect(res).toEqual({ ok: false, status: 409, error: message, code });
    expect(d.extract).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
  });

  it('409 when an open claim exists', async () => {
    const { db, upload } = makeDb({ openClaims: [{ id: 'c' }] });
    const res = await processReceiptUpload(input(db, file(PDF, 'd.pdf', 'application/pdf')), deps().d);
    expect(res).toMatchObject({ status: 409, code: 'CLAIM_OPEN' });
    expect(upload).not.toHaveBeenCalled();
  });

  it('409 for a cancelled registration', async () => {
    const { db } = makeDb({ registration: { status: 'cancelled' } });
    const res = await processReceiptUpload(input(db, file(PDF, 'd.pdf', 'application/pdf')), deps().d);
    expect(res).toMatchObject({ status: 409, code: 'REGISTRATION_CANCELLED' });
  });
});

describe('gate decisions', () => {
  it('422 with the Turkish message when readable text is not a bank receipt', async () => {
    const { db, upload } = makeDb();
    const { d } = deps({
      extract: async () => ({ text: 'Alışveriş listesi: süt, ekmek, peynir, domates ve biber', method: 'pdf-text', pageCount: 1 }),
    });
    const res = await processReceiptUpload(input(db, file(PDF, 'd.pdf', 'application/pdf')), d);
    expect(res).toEqual({ ok: false, status: 422, error: RECEIPT_NOT_RECOGNIZED_ERROR, confidence: 'weak', extractMethod: 'pdf-text' });
    expect(upload).not.toHaveBeenCalled();
  });

  it('accepts an unreadable but verified file so an admin reviews it visually', async () => {
    const { db } = makeDb();
    const { d } = deps({ extract: async () => ({ text: '', method: 'empty', pageCount: 1 }) });
    const res = await processReceiptUpload(input(db, file(PDF, 'd.pdf', 'application/pdf')), d);
    expect(res).toMatchObject({ ok: true, confidence: 'weak', extractMethod: 'empty' });
  });
});

describe('upload and claim', () => {
  it('stores a PDF under <user>/<registration>/<uuid>.pdf and submits the claim', async () => {
    const { db, upload, rpc } = makeDb();
    const longTail = 'x'.repeat(6_000);
    const { d } = deps({ extract: async () => ({ text: bankText(longTail), method: 'pdf-text', pageCount: 1 }) });
    const res = await processReceiptUpload(
      input(db, file(PDF, '  Ekim\u0000\u0007 dekontu ' + 'ü'.repeat(200) + '.pdf', 'application/pdf')),
      d
    );
    expect(res).toEqual({
      ok: true,
      claimId: 'claim-1',
      confidence: 'strong',
      codeMatched: true,
      amountMatched: true,
      ibanMatched: true,
      extractMethod: 'pdf-text',
      storedBytes: PDF.length,
    });

    const [path, body, opts] = upload.mock.calls[0];
    expect(path).toBe(`${USER}/${REG_ID}/${NEW_ID}.pdf`);
    expect(Buffer.compare(body, PDF)).toBe(0); // PDFs are kept as is
    expect(opts).toMatchObject({ contentType: 'application/pdf', upsert: false });

    const [name, args] = rpc.mock.calls.find(([n]) => n === 'submit_payment_claim')!;
    expect(name).toBe('submit_payment_claim');
    expect(args).toMatchObject({
      p_registration_id: REG_ID,
      p_receipt_path: path,
      p_mime: 'application/pdf',
      p_confidence: 'strong',
      p_extract_method: 'pdf-text',
      p_code_matched: true,
    });
    const fileName = args.p_file_name as string;
    expect(fileName.length).toBeLessThanOrEqual(120);
    expect(fileName.startsWith('Ekim dekontu')).toBe(true);
    const ocr = args.p_ocr as Record<string, unknown>;
    expect(Object.keys(ocr).sort()).toEqual(['amount', 'code', 'dateText', 'iban', 'rawText']);
    expect((ocr.rawText as string).length).toBe(5_000);
  });

  it('strips EXIF from a JPEG before upload', async () => {
    const jpeg = await sharp({ create: { width: 40, height: 30, channels: 3, background: '#2D6AF6' } })
      .jpeg()
      .withExif({ IFD0: { Copyright: 'GPS 41.37N 33.77E' } })
      .toBuffer();
    expect((await sharp(jpeg).metadata()).exif).toBeDefined();

    const { db, upload } = makeDb();
    const { d } = deps({ extract: async () => ({ text: bankText(), method: 'ocr', pageCount: 1 }) });
    const res = await processReceiptUpload(input(db, file(jpeg, 'foto.jpg', 'image/jpeg')), d);
    expect(res).toMatchObject({ ok: true, extractMethod: 'ocr' });

    const [path, body, opts] = upload.mock.calls[0];
    expect(path).toBe(`${USER}/${REG_ID}/${NEW_ID}.jpg`);
    expect(opts).toMatchObject({ contentType: 'image/jpeg' });
    const meta = await sharp(body).metadata();
    expect(meta.format).toBe('jpeg');
    expect(meta.exif).toBeUndefined();
  });

  it('downscales a large PNG to 1600 px JPEG for storage while OCR reads the original', async () => {
    const png = await sharp({ create: { width: 3200, height: 1000, channels: 3, background: '#ffffff' } }).png().toBuffer();
    const { db, upload, rpc } = makeDb();
    const seen: Array<{ size: number; mime: string }> = [];
    const { d } = deps({
      extract: async (buf, mime) => {
        seen.push({ size: buf.length, mime });
        return { text: bankText(), method: 'ocr', pageCount: 1 };
      },
    });
    const res = await processReceiptUpload(input(db, file(png, 'ekran.png', 'image/png')), d);
    expect(seen).toEqual([{ size: png.length, mime: 'image/png' }]);
    const [path, body, opts] = upload.mock.calls[0];
    expect(path).toBe(`${USER}/${REG_ID}/${NEW_ID}.jpg`);
    expect(opts).toMatchObject({ contentType: 'image/jpeg' });
    const meta = await sharp(body).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(['jpeg', 1600, 500]);
    expect(res).toMatchObject({ ok: true, storedBytes: body.length });
    const args = rpc.mock.calls.find(([n]) => n === 'submit_payment_claim')![1];
    expect(args.p_mime).toBe('image/jpeg');
  });

  it('does not upscale small images and keeps WebP as WebP', async () => {
    const webp = await sharp({ create: { width: 300, height: 200, channels: 3, background: '#ffffff' } }).webp().toBuffer();
    const { db, upload } = makeDb();
    const { d } = deps({ extract: async () => ({ text: bankText(), method: 'ocr', pageCount: 1 }) });
    await processReceiptUpload(input(db, file(webp, 'a.webp', 'image/webp')), d);
    const [path, body] = upload.mock.calls[0];
    expect(path.endsWith('.webp')).toBe(true);
    const meta = await sharp(body).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(['webp', 300, 200]);
  });

  it('uses a 45-second OCR cap by default', async () => {
    const { RECEIPT_EXTRACT_TIMEOUT_MS } = await import('@/lib/payments/receipt-pipeline');
    expect(RECEIPT_EXTRACT_TIMEOUT_MS).toBe(45_000);
  });

  it('deletes the uploaded object with the service role when the RPC fails', async () => {
    const { db, upload } = makeDb({ rpc: { data: null, error: { code: 'P0001', message: 'CLAIM_OPEN' } } });
    const { d, remove } = deps();
    const res = await processReceiptUpload(input(db, file(PDF, 'd.pdf', 'application/pdf')), d);
    expect(res).toEqual({ ok: false, status: 409, error: 'Zaten incelemede bir dekont var.', code: 'CLAIM_OPEN' });
    expect(remove).toHaveBeenCalledWith([upload.mock.calls[0][0]]);
  });

  it('unknown RPC errors become 500 without leaking the database message', async () => {
    const { db } = makeDb({ rpc: { data: null, error: { code: 'XX000', message: 'secret internals' } } });
    const { d, remove } = deps();
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = await processReceiptUpload(input(db, file(PDF, 'd.pdf', 'application/pdf')), d);
    spy.mockRestore();
    expect(res).toEqual({ ok: false, status: 500, error: 'Yükleme başarısız' });
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('a storage policy refusal is 403 and no claim is created', async () => {
    const { db, rpc } = makeDb({ uploadError: { statusCode: '403', message: 'new row violates row-level security policy' } });
    const res = await processReceiptUpload(input(db, file(PDF, 'd.pdf', 'application/pdf')), deps().d);
    expect(res).toMatchObject({ ok: false, status: 403, code: 'FORBIDDEN' });
    expect(rpc.mock.calls.some(([n]) => n === 'submit_payment_claim')).toBe(false);
  });
});

describe('helpers', () => {
  it('path format never uses the user file name', () => {
    expect(receiptObjectPath(USER, REG_ID, 'image/webp', NEW_ID)).toBe(`${USER}/${REG_ID}/${NEW_ID}.webp`);
    expect(() => receiptObjectPath(USER, REG_ID, 'application/x-msdownload', NEW_ID)).toThrow();
  });

  it('sanitizes display names and truncates raw text', () => {
    expect(sanitizeReceiptFileName('\u0000\u001b')).toBe('dekont');
    expect(sanitizeReceiptFileName('a\nb\tc.pdf')).toBe('a b c.pdf');
    expect(sanitizeReceiptFileName('é'.repeat(300))).toHaveLength(120);
    expect(truncateRawText('a'.repeat(5_001))).toHaveLength(5_000);
    expect(truncateRawText(null)).toBe('');
  });

  beforeEach(() => vi.useRealTimers());

  it('falls back to extractMethod empty on timeout or error', async () => {
    const never = () => new Promise<ReceiptExtractResult>(() => undefined);
    expect(await extractWithTimeout(never, PDF, 'application/pdf', 20)).toEqual({ text: '', method: 'empty', pageCount: 0 });
    const boom = async (): Promise<ReceiptExtractResult> => {
      throw new Error('tesseract crashed');
    };
    expect(await extractWithTimeout(boom, PDF, 'application/pdf', 1_000)).toMatchObject({ method: 'empty' });
  });

  it('a hanging extractor still yields a claim for admin review', async () => {
    const { db } = makeDb();
    const { d } = deps({ extract: () => new Promise(() => undefined), extractTimeoutMs: 20 });
    const res = await processReceiptUpload(input(db, file(PDF, 'd.pdf', 'application/pdf')), d);
    expect(res).toMatchObject({ ok: true, extractMethod: 'empty', confidence: 'weak' });
  });
});
