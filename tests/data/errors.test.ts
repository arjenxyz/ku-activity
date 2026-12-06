import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DATA_ERROR_CODES,
  DATA_ERRORS,
  dataErrorResponse,
  demoForbidden,
  isLegacyDemo,
  toDataErrorCode,
} from '@/lib/data/errors';

function rpcError(code: string) {
  // Shape of a PostgrestError from `raise exception '<CODE>' using errcode = 'P0001'`.
  return { message: code, code: 'P0001', details: null, hint: null };
}

afterEach(() => vi.restoreAllMocks());

describe('dataErrorResponse', () => {
  it.each([
    ['UNAUTHORIZED', 401, 'Oturum açmanız gerekiyor'],
    ['FORBIDDEN', 403, 'Bu işlem için yetkin yok'],
    ['NOT_FOUND', 404, 'Kayıt bulunamadı'],
    ['EVENT_FULL', 409, 'Etkinlik kontenjanı dolu'],
    ['ALREADY_REGISTERED', 409, 'Bu etkinliğe zaten kayıtlısın'],
    ['REGISTRATION_CLOSED', 409, 'Kayıt kapalı'],
    ['CLAIM_OPEN', 409, 'Zaten incelemede bir dekont var'],
    ['TOKEN_USED', 409, 'Bu QR zaten kullanıldı'],
    ['TOKEN_EXPIRED', 410, 'QR süresi dolmuş'],
    ['FEE_NOT_CLEARED', 409, 'Ücret onayı olmadan giriş yapılamaz'],
    ['INVALID_INPUT', 400, 'Girdiğin bilgileri kontrol et'],
    ['DAY_REQUIRED', 400, 'Gün seçmelisin'],
  ] as const)('maps RPC error %s to %i', async (code, status, message) => {
    const res = dataErrorResponse(rpcError(code), 'yedek');
    expect(res.status).toBe(status);
    expect(await res.json()).toEqual({ error: message, code });
  });

  it('has a status and Turkish message for every code', () => {
    for (const code of DATA_ERROR_CODES) {
      const entry = DATA_ERRORS[code];
      expect(entry.status).toBeGreaterThanOrEqual(400);
      expect(entry.message.length).toBeGreaterThan(0);
    }
  });

  it('accepts thrown Errors, domain results and bare codes', async () => {
    expect(dataErrorResponse(new Error('WRONG_EVENT'), 'x').status).toBe(400);
    expect(dataErrorResponse({ ok: false, code: 'NOT_FOUND' }, 'x').status).toBe(404);
    expect(toDataErrorCode('SAME_PERSON')).toBe('SAME_PERSON');
  });

  it('maps safe Postgres/PostgREST codes', async () => {
    const rls = dataErrorResponse({ code: '42501', message: 'new row violates row-level security policy for table "events"' }, 'x');
    expect(rls.status).toBe(403);
    expect(await rls.json()).toEqual({ error: 'Bu işlem için yetkin yok', code: 'FORBIDDEN' });
    expect(dataErrorResponse({ code: 'PGRST116', message: 'JSON object requested' }, 'x').status).toBe(404);
    expect(dataErrorResponse({ code: '22P02', message: 'invalid input syntax for type uuid' }, 'x').status).toBe(400);
    const dup = dataErrorResponse({ code: '23505', message: 'duplicate key value violates unique constraint "events_slug_key"' }, 'x');
    expect(dup.status).toBe(409);
    expect(JSON.stringify(await dup.json())).not.toContain('events_slug_key');
  });

  it('returns 500 with the fallback for unknown errors and never leaks the raw message', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const raw = { code: 'XX000', message: 'relation "public.secret_table" does not exist', details: 'internal' };
    const res = dataErrorResponse(raw, 'Etkinlikler yüklenemedi');
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body).toEqual({ error: 'Etkinlikler yüklenemedi' });
    expect(JSON.stringify(body)).not.toContain('secret_table');
    expect(log).toHaveBeenCalledTimes(1);

    const thrown = dataErrorResponse(new Error('boom: password=hunter2'), 'Sistem hatası');
    expect(thrown.status).toBe(500);
    expect(await thrown.json()).toEqual({ error: 'Sistem hatası' });
    expect(dataErrorResponse(undefined, 'x').status).toBe(500);
  });
});

describe('demo helpers', () => {
  it('demoForbidden is a 403 with the Turkish message', async () => {
    const res = demoForbidden();
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'Demo oturumunda bu işlem yapılamaz' });
  });

  it('isLegacyDemo only matches cookie demo ids', () => {
    expect(isLegacyDemo({ userId: 'demo-student' })).toBe(true);
    expect(isLegacyDemo({ userId: 'demo-admin' })).toBe(true);
    expect(isLegacyDemo({ userId: '0b8f4c1e-2d6a-4f3b-9c1e-2d6a4f3b9c1e' })).toBe(false);
    // A real seeded demo account (SEC-02) has a UUID and must not be blocked.
    expect(isLegacyDemo({ userId: '11111111-1111-4111-8111-111111111111', demo: true } as { userId: string })).toBe(false);
  });
});
