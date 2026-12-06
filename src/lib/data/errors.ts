import { NextResponse } from 'next/server';
import { logServerError } from '@/lib/safe-api-error';

/** Codes raised by the RPCs (`raise exception '<CODE>' using errcode = 'P0001'`), see supabase/README.md. */
export const DATA_ERROR_CODES = [
  'UNAUTHORIZED',
  'FORBIDDEN',
  'NOT_FOUND',
  'REGISTRATION_CLOSED',
  'EVENT_FULL',
  'ALREADY_REGISTERED',
  'DAY_REQUIRED',
  'INVALID_DAY',
  'INVALID_ACTIVITY',
  'DEADLINE_PASSED',
  'WRONG_EVENT',
  'REGISTRATION_CANCELLED',
  'FEE_NOT_CLEARED',
  'IN_USE',
  'INVALID_INPUT',
  'CLAIM_OPEN',
  'ALREADY_REVIEWED',
  'DISCLAIMER_REQUIRED',
  'NOTE_REQUIRED',
  'ALREADY_PAID',
  'TOKEN_USED',
  'TOKEN_EXPIRED',
  'SAME_PERSON',
  'HAS_PAYMENTS',
  'FEE_LOCKED',
  'PAYMENT_LOCKED',
] as const;

export type DataErrorCode = (typeof DATA_ERROR_CODES)[number];

export type DataErrorBody = { error: string; code?: DataErrorCode };

/** HTTP status and short Turkish message for each code (wording reused from the in-memory stores where one existed). */
export const DATA_ERRORS: Record<DataErrorCode, { status: number; message: string }> = {
  UNAUTHORIZED: { status: 401, message: 'Oturum açmanız gerekiyor' },
  FORBIDDEN: { status: 403, message: 'Bu işlem için yetkin yok' },
  NOT_FOUND: { status: 404, message: 'Kayıt bulunamadı' },
  REGISTRATION_CLOSED: { status: 409, message: 'Kayıt kapalı' },
  EVENT_FULL: { status: 409, message: 'Etkinlik kontenjanı dolu' },
  ALREADY_REGISTERED: { status: 409, message: 'Bu etkinliğe zaten kayıtlısın' },
  DAY_REQUIRED: { status: 400, message: 'Gün seçmelisin' },
  INVALID_DAY: { status: 400, message: 'Geçersiz gün seçimi' },
  INVALID_ACTIVITY: { status: 400, message: 'Geçersiz aktivite seçimi' },
  DEADLINE_PASSED: { status: 409, message: 'Kayıt son tarihi geçti; iptal için yöneticiye başvur' },
  WRONG_EVENT: { status: 400, message: 'Bu kod bu etkinliğe ait değil' },
  REGISTRATION_CANCELLED: { status: 409, message: 'Kayıt iptal edilmiş' },
  FEE_NOT_CLEARED: { status: 409, message: 'Ücret onayı olmadan giriş yapılamaz' },
  IN_USE: { status: 409, message: 'Bu gün/aktivite/kart kayıtlarda kullanılıyor, silinemez' },
  INVALID_INPUT: { status: 400, message: 'Girdiğin bilgileri kontrol et' },
  CLAIM_OPEN: { status: 409, message: 'Zaten incelemede bir dekont var' },
  ALREADY_REVIEWED: { status: 409, message: 'Talep zaten sonuçlanmış' },
  DISCLAIMER_REQUIRED: { status: 400, message: 'Onay için sorumluluk metnini kabul etmelisiniz' },
  NOTE_REQUIRED: { status: 400, message: 'Red nedeni yazmalısınız' },
  ALREADY_PAID: { status: 409, message: 'Ödeme zaten tamamlanmış' },
  TOKEN_USED: { status: 409, message: 'Bu QR zaten kullanıldı' },
  TOKEN_EXPIRED: { status: 410, message: 'QR süresi dolmuş' },
  SAME_PERSON: { status: 400, message: 'Aynı yetkiliye devredilemez' },
  HAS_PAYMENTS: { status: 409, message: 'Ödeme alınmış etkinlik silinemez; arşivleyebilirsin' },
  FEE_LOCKED: { status: 409, message: 'Kayıt alınmış bir etkinliğin ücreti değiştirilemez' },
  PAYMENT_LOCKED: { status: 409, message: 'Ödemesi olan kayıt yalnızca yönetici tarafından iptal edilebilir' },
};

const CODE_SET = new Set<string>(DATA_ERROR_CODES);

export function isDataErrorCode(value: unknown): value is DataErrorCode {
  return typeof value === 'string' && CODE_SET.has(value);
}

/** Postgres / PostgREST codes that are not RPC codes but have a safe meaning. */
const PG_CODE_MAP: Record<string, DataErrorCode> = {
  '42501': 'FORBIDDEN', // RLS / permission denied
  PGRST116: 'NOT_FOUND', // .single() found no row
  PGRST301: 'UNAUTHORIZED', // JWT expired / invalid
  PGRST303: 'UNAUTHORIZED',
  '22P02': 'INVALID_INPUT', // invalid text representation (bad uuid, enum…)
  '22007': 'INVALID_INPUT', // invalid datetime
  '22008': 'INVALID_INPUT',
  '23502': 'INVALID_INPUT', // not null
  '23503': 'INVALID_INPUT', // foreign key
  '23514': 'INVALID_INPUT', // check constraint
};

/** Resolve a DataErrorCode from a PostgrestError, a thrown Error, an `{ ok: false, code }` result or a bare code. */
export function toDataErrorCode(error: unknown): DataErrorCode | null {
  if (isDataErrorCode(error)) return error;
  if (!error || typeof error !== 'object') return null;
  const o = error as { code?: unknown; message?: unknown };
  const message = typeof o.message === 'string' ? o.message.trim() : '';
  const code = typeof o.code === 'string' ? o.code : '';
  // RPC raise: errcode P0001, message is the code.
  if (isDataErrorCode(message)) return message;
  // Domain results `{ ok: false, code }`.
  if (isDataErrorCode(code)) return code;
  if (code && PG_CODE_MAP[code]) return PG_CODE_MAP[code];
  return null;
}

/**
 * Map any data-layer error to a JSON response `{ error, code? }`.
 * Known codes get their status and Turkish message; unique violations get 409; anything else is
 * logged server-side and answered with 500 + `fallback`. Raw database messages never reach the client.
 */
export function dataErrorResponse(error: unknown, fallback: string): NextResponse<DataErrorBody> {
  const code = toDataErrorCode(error);
  if (code) {
    const { status, message } = DATA_ERRORS[code];
    return NextResponse.json({ error: message, code }, { status });
  }
  if (error && typeof error === 'object' && (error as { code?: unknown }).code === '23505') {
    return NextResponse.json({ error: 'Bu kayıt zaten var' }, { status: 409 });
  }
  logServerError('data', error);
  return NextResponse.json({ error: fallback }, { status: 500 });
}

/** 403 for data-changing requests from a legacy cookie demo session. */
export function demoForbidden(): NextResponse<DataErrorBody> {
  return NextResponse.json({ error: 'Demo oturumunda bu işlem yapılamaz' }, { status: 403 });
}

/**
 * True for legacy cookie demo sessions (no Supabase user; SEC-01 gives them ids like `demo-student`).
 * Do not use `user.demo`: real seeded demo accounts (SEC-02) also have `demo === true` and must work.
 */
export function isLegacyDemo(user: { userId: string }): boolean {
  return user.userId.startsWith('demo-');
}
