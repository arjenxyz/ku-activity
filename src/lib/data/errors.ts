import { NextResponse } from 'next/server';
import { apiCodeMessage, userErrorMessage } from '@/lib/i18n/error-messages';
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
  'ACTIVE_EVENT_LIMIT',
  'INVALID_STAFF',
  'ALREADY_ASSIGNED',
] as const;

export type DataErrorCode = (typeof DATA_ERROR_CODES)[number];

export type DataErrorBody = { error: string; code?: DataErrorCode };

/** HTTP status per code. User-facing text comes from src/lib/i18n/error-messages.ts (`apiCodeMessage`). */
export const DATA_ERROR_STATUS: Record<DataErrorCode, number> = {
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  REGISTRATION_CLOSED: 409,
  EVENT_FULL: 409,
  ALREADY_REGISTERED: 409,
  DAY_REQUIRED: 400,
  INVALID_DAY: 400,
  INVALID_ACTIVITY: 400,
  DEADLINE_PASSED: 409,
  WRONG_EVENT: 400,
  REGISTRATION_CANCELLED: 409,
  FEE_NOT_CLEARED: 409,
  IN_USE: 409,
  INVALID_INPUT: 400,
  CLAIM_OPEN: 409,
  ALREADY_REVIEWED: 409,
  DISCLAIMER_REQUIRED: 400,
  NOTE_REQUIRED: 400,
  ALREADY_PAID: 409,
  TOKEN_USED: 409,
  TOKEN_EXPIRED: 410,
  SAME_PERSON: 400,
  HAS_PAYMENTS: 409,
  FEE_LOCKED: 409,
  PAYMENT_LOCKED: 409,
  ACTIVE_EVENT_LIMIT: 409,
  INVALID_STAFF: 400,
  ALREADY_ASSIGNED: 409,
};

/** Turkish text for a code, from the shared i18n table. */
export function dataErrorMessage(code: DataErrorCode): string {
  return apiCodeMessage(code, 'tr') ?? userErrorMessage(code, null, 'tr');
}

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
    return NextResponse.json({ error: dataErrorMessage(code), code }, { status: DATA_ERROR_STATUS[code] });
  }
  if (error && typeof error === 'object' && (error as { code?: unknown }).code === '23505') {
    return NextResponse.json({ error: userErrorMessage({ code: '23505' }, null, 'tr') }, { status: 409 });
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
