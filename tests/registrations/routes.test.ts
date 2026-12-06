import { afterEach, describe, expect, it, vi } from 'vitest';
import { createClient } from '@/utils/supabase/server';
import { encryptCheckinToken } from '@/lib/checkin-token';
import { jsonRequest, makeSession, mockSession, routeParams, SESSIONS } from '../helpers';
import * as list from '@/app/api/registrations/route';
import * as one from '@/app/api/registrations/[id]/route';
import * as token from '@/app/api/registrations/[id]/token/route';
import { dataErrorMessage, type DataErrorCode } from '@/lib/data/errors';
import { userErrorMessage } from '@/lib/i18n/error-messages';
import { parseRegistrationBody, registerForEvent, registrationErrorResponse } from '@/lib/data/registrations';
import {
  ADMIN_ID,
  CARD_1,
  CARD_2,
  DAY_1,
  EVENT_ID,
  STUDENT_A,
  STUDENT_B,
  eventRow,
  record,
  registrationsDb,
  rpcError,
} from './fake-db';

const A = makeSession('student', STUDENT_A, 'Ayşe');
const B = makeSession('student', STUDENT_B, 'Mehmet');
const ADMIN = makeSession('admin', ADMIN_ID, 'Yönetici');
const REG_A = '11111111-0000-4000-8000-000000000001';

function useDb(fake: ReturnType<typeof registrationsDb>) {
  vi.mocked(createClient).mockImplementation((async () => fake.db) as unknown as typeof createClient);
  return fake;
}

afterEach(() => vi.mocked(createClient).mockReset());

function post(body: unknown) {
  return list.POST(jsonRequest('/api/registrations', 'POST', body));
}

/** register_for_event double that inserts into the fake table (capacity enforced like the RPC). */
function registerRpc(fake: { state: { rows: ReturnType<typeof record>[] } }, viewer: string, capacity = 10) {
  return (args: Record<string, unknown>) => {
    const active = fake.state.rows.filter((r) => r.event_id === args.p_event_id && r.status !== 'cancelled');
    if (active.some((r) => r.profile_id === viewer)) return rpcError('ALREADY_REGISTERED');
    if (active.length >= capacity) return rpcError('EVENT_FULL');
    const row = record({
      id: `11111111-0000-4000-8000-0000000000${String(fake.state.rows.length + 10).padStart(2, '0')}`,
      profile_id: viewer,
      registration_no: `ABN-2027-${String(fake.state.rows.length + 1).padStart(6, '0')}`,
      manual_code: args.p_manual_code as string,
      checkin_token_encrypted: args.p_token_encrypted as string,
    } as never);
    fake.state.rows.push(row);
    return { data: { id: row.id }, error: null };
  };
}

describe('POST /api/registrations body validation', () => {
  it('requires an event id', () => {
    expect(parseRegistrationBody({})).toMatchObject({ ok: false, status: 400, error: 'Etkinlik seçilmedi' });
    expect(parseRegistrationBody(null)).toMatchObject({ ok: false, status: 400 });
  });

  it('rejects malformed day and activity ids', () => {
    expect(parseRegistrationBody({ eventId: 'x', dayIds: ['abana-d1'] })).toMatchObject({ ok: false, error: 'Geçersiz gün' });
    expect(parseRegistrationBody({ eventId: 'x', dayIds: 'nope' })).toMatchObject({ ok: false });
    expect(parseRegistrationBody({ eventId: 'x', activityIds: [1, DAY_1] })).toMatchObject({ ok: true });
    expect(parseRegistrationBody({ eventId: 'x', activityIds: ['b'] })).toMatchObject({ ok: false, error: 'Geçersiz aktivite' });
  });

  it('dedupes ids, trims and caps logistics, drops unknown keys', () => {
    const out = parseRegistrationBody({
      eventId: ` ${EVENT_ID} `,
      dayIds: [DAY_1, DAY_1],
      logistics: { transport: ' otobus ', note: 'n'.repeat(900), extra: 'x' },
    });
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.input.eventId).toBe(EVENT_ID);
    expect(out.input.dayIds).toEqual([DAY_1]);
    expect(out.input.logistics.transport).toBe('otobus');
    expect(out.input.logistics.note).toHaveLength(500);
    expect(out.input.logistics).not.toHaveProperty('extra');
  });
});

describe('POST /api/registrations', () => {
  it('calls register_for_event with a token hash, encrypted token and manual code, returns 201', async () => {
    const fake = registrationsDb({ viewer: STUDENT_A });
    fake.rpc.mockImplementation(async (name: string, args: Record<string, unknown> = {}) =>
      name === 'register_for_event' ? registerRpc(fake, STUDENT_A)(args) : rpcError('NOT_FOUND')
    );
    useDb(fake);
    mockSession(A);
    const res = await post({ eventId: EVENT_ID, dayIds: [DAY_1], logistics: { meal: 'standart' } });
    expect(res.status).toBe(201);
    const body = (await res.json()) as { registration: Record<string, unknown> };
    expect(body.registration).toMatchObject({ eventId: EVENT_ID, status: 'confirmed', canShowQr: true });
    expect(JSON.stringify(body)).not.toMatch(/tokenHash|tokenEncrypted|checkin_token/);
    const args = fake.rpc.mock.calls[0]![1] as Record<string, unknown>;
    expect(args).toMatchObject({ p_event_id: EVENT_ID, p_day_ids: [DAY_1], p_activity_ids: [], p_logistics: { meal: 'standart' } });
    expect(args.p_token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(args.p_manual_code).toMatch(/^EMS-[A-HJ-NP-Z2-9]{6}$/);
    expect(typeof args.p_token_encrypted).toBe('string');
  });

  it('resolves a slug to the event id', async () => {
    const fake = registrationsDb({ viewer: STUDENT_A, events: [{ id: EVENT_ID, slug: 'abana-gezisi' }] });
    fake.rpc.mockImplementation(async (_name: string, args: Record<string, unknown> = {}) => registerRpc(fake, STUDENT_A)(args));
    useDb(fake);
    mockSession(A);
    expect((await post({ eventId: 'abana-gezisi', dayIds: [DAY_1] })).status).toBe(201);
    expect((fake.rpc.mock.calls[0]![1] as Record<string, unknown>).p_event_id).toBe(EVENT_ID);
    expect((await post({ eventId: 'yok-boyle-bir-etkinlik' })).status).toBe(404);
  });

  it.each([
    ['EVENT_FULL', 409],
    ['ALREADY_REGISTERED', 409],
    ['REGISTRATION_CLOSED', 400],
    ['DAY_REQUIRED', 400],
    ['INVALID_DAY', 400],
    ['INVALID_ACTIVITY', 400],
  ])('maps %s to %i', async (code, status) => {
    const fake = useDb(registrationsDb({ viewer: STUDENT_A, rpc: { register_for_event: () => rpcError(code) } }));
    mockSession(A);
    const res = await post({ eventId: EVENT_ID, dayIds: [DAY_1] });
    expect(res.status).toBe(status);
    expect(await res.json()).toEqual({ error: dataErrorMessage(code as DataErrorCode), code });
    expect(fake.rpc).toHaveBeenCalledTimes(1);
  });

  it('an unknown event (RPC NOT_FOUND) is 404 "Etkinlik bulunamadı"', async () => {
    useDb(registrationsDb({ viewer: STUDENT_A, rpc: { register_for_event: () => rpcError('NOT_FOUND') } }));
    mockSession(A);
    const res = await post({ eventId: EVENT_ID, dayIds: [DAY_1] });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'Etkinlik bulunamadı', code: 'NOT_FOUND' });
  });

  it('EVENT_FULL shows the full-event text in Turkish and English on the client', async () => {
    useDb(registrationsDb({ viewer: STUDENT_A, rpc: { register_for_event: () => rpcError('EVENT_FULL') } }));
    mockSession(A);
    const payload = await (await post({ eventId: EVENT_ID, dayIds: [DAY_1] })).json();
    expect(userErrorMessage(payload, null, 'tr')).toMatch(/kontenjan/i);
    expect(userErrorMessage(payload, null, 'en')).toMatch(/full/i);
  });

  it('retries once with a new code on a unique collision, then gives up', async () => {
    const fake = registrationsDb({ viewer: STUDENT_A });
    let calls = 0;
    fake.rpc.mockImplementation(async (_name: string, args: Record<string, unknown> = {}) => {
      calls += 1;
      if (calls === 1) return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "event_registrations_manual_code_key"' } };
      return registerRpc(fake, STUDENT_A)(args);
    });
    useDb(fake);
    mockSession(A);
    expect((await post({ eventId: EVENT_ID, dayIds: [DAY_1] })).status).toBe(201);
    const [first, second] = fake.rpc.mock.calls.map((c) => c[1] as Record<string, unknown>);
    expect(first!.p_manual_code).not.toBe(second!.p_manual_code);

    const always = useDb(registrationsDb({ viewer: STUDENT_A, rpc: { register_for_event: () => ({ data: null, error: { code: '23505', message: 'dup' } }) } }));
    const res = await post({ eventId: EVENT_ID, dayIds: [DAY_1] });
    expect(res.status).toBe(409);
    expect(always.rpc).toHaveBeenCalledTimes(2);
  });

  it('two students on a capacity-1 event at the same moment: one wins, the other gets "Kontenjan doldu"', async () => {
    // The real guarantee is the row lock in register_for_event (checked on Postgres, see the PR).
    // Here both requests run in parallel against one shared table.
    const rows: ReturnType<typeof record>[] = [];
    const makeFor = (viewer: string) => {
      const fake = registrationsDb({ viewer });
      fake.state.rows = rows;
      fake.rpc.mockImplementation(async (_n: string, args: Record<string, unknown> = {}) => registerRpc(fake, viewer, 1)(args));
      return fake;
    };
    const input = { dayIds: [DAY_1], activityIds: [], logistics: {} };
    const results = await Promise.allSettled([
      registerForEvent(makeFor(STUDENT_A).db, EVENT_ID, input),
      registerForEvent(makeFor(STUDENT_B).db, EVENT_ID, input),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    const loser = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    const res = registrationErrorResponse(loser.reason, 'Kayıt başarısız');
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: 'EVENT_FULL' });
    expect(rows.filter((r) => r.status !== 'cancelled')).toHaveLength(1);
  });

  it('legacy cookie demo session cannot register', async () => {
    mockSession(SESSIONS.student);
    const res = await post({ eventId: EVENT_ID, dayIds: [DAY_1] });
    expect(res.status).toBe(403);
  });
});

describe('GET /api/registrations', () => {
  it('lists only the caller’s registrations, newest first, filtered by profile_id', async () => {
    const fake = useDb(
      registrationsDb({
        viewer: STUDENT_A,
        rows: [record(), record({ id: '11111111-0000-4000-8000-000000000002', profile_id: STUDENT_B })],
      })
    );
    mockSession(A);
    const res = await list.GET();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { registrations: Array<{ id: string }> };
    expect(body.registrations.map((r) => r.id)).toEqual([REG_A]);
    expect(fake.calls).toContainEqual({ table: 'event_registrations', op: 'eq', args: ['profile_id', STUDENT_A] });
    expect(fake.calls).toContainEqual({ table: 'event_registrations', op: 'order', args: ['registered_at', { ascending: false }] });
    const select = fake.calls.find((c) => c.op === 'select')!.args[0] as string;
    expect(select).not.toMatch(/checkin_token/);
  });

  it('a database error becomes a 500 with a Turkish message', async () => {
    const fake = registrationsDb({ viewer: STUDENT_A });
    fake.from.mockImplementation((() => {
      const q: Record<string, unknown> = {};
      for (const op of ['select', 'eq', 'order']) q[op] = () => q;
      q.then = (resolve: (v: unknown) => unknown) => resolve({ data: null, error: { code: 'XX000', message: 'boom internal' } });
      return q;
    }) as never);
    useDb(fake);
    mockSession(A);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await list.GET();
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toMatch(/boom/);
  });
});

describe('GET|DELETE /api/registrations/[id]', () => {
  it('owner and admin read it; another student gets 404', async () => {
    const rows = [record()];
    useDb(registrationsDb({ viewer: STUDENT_A, rows }));
    mockSession(A);
    expect((await one.GET(jsonRequest(`/api/registrations/${REG_A}`), routeParams({ id: REG_A }))).status).toBe(200);

    useDb(registrationsDb({ viewer: ADMIN_ID, asAdmin: true, rows }));
    mockSession(ADMIN);
    expect((await one.GET(jsonRequest(`/api/registrations/${REG_A}`), routeParams({ id: REG_A }))).status).toBe(200);

    useDb(registrationsDb({ viewer: STUDENT_B, rows }));
    mockSession(B);
    expect((await one.GET(jsonRequest(`/api/registrations/${REG_A}`), routeParams({ id: REG_A }))).status).toBe(404);
    // Even if RLS let the row through, the owner check still hides it.
    useDb(registrationsDb({ viewer: STUDENT_B, asAdmin: true, rows }));
    expect((await one.GET(jsonRequest(`/api/registrations/${REG_A}`), routeParams({ id: REG_A }))).status).toBe(404);
  });

  it('a student cannot cancel another student’s registration', async () => {
    const fake = useDb(registrationsDb({ viewer: STUDENT_B, asAdmin: true, rows: [record()] }));
    mockSession(B);
    const res = await one.DELETE(jsonRequest(`/api/registrations/${REG_A}`, 'DELETE'), routeParams({ id: REG_A }));
    expect(res.status).toBe(404);
    expect(fake.rpc).not.toHaveBeenCalled();
  });

  it.each([['DEADLINE_PASSED'], ['PAYMENT_LOCKED']])('cancel maps %s', async (code) => {
    useDb(registrationsDb({ viewer: STUDENT_A, rows: [record()], rpc: { cancel_registration: () => rpcError(code) } }));
    mockSession(A);
    const res = await one.DELETE(jsonRequest(`/api/registrations/${REG_A}`, 'DELETE'), routeParams({ id: REG_A }));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: dataErrorMessage(code as DataErrorCode), code });
  });

  it('cancel, then register again for the same event', async () => {
    const fake = registrationsDb({ viewer: STUDENT_A, rows: [record()] });
    fake.rpc.mockImplementation(async (name: string, args: Record<string, unknown> = {}) => {
      if (name === 'cancel_registration') {
        const row = fake.state.rows.find((r) => r.id === args.p_registration_id)!;
        row.status = 'cancelled';
        return { data: row, error: null };
      }
      return registerRpc(fake, STUDENT_A)(args);
    });
    useDb(fake);
    mockSession(A);
    expect((await post({ eventId: EVENT_ID, dayIds: [DAY_1] })).status).toBe(409); // already registered
    const del = await one.DELETE(jsonRequest(`/api/registrations/${REG_A}`, 'DELETE'), routeParams({ id: REG_A }));
    expect(del.status).toBe(200);
    expect((await del.json()).registration).toMatchObject({ status: 'cancelled', statusLabel: 'İptal' });
    const again = await post({ eventId: EVENT_ID, dayIds: [DAY_1] });
    expect(again.status).toBe(201);
    const mine = (await (await list.GET()).json()).registrations as Array<{ status: string }>;
    expect(mine.map((r) => r.status).sort()).toEqual(['cancelled', 'confirmed']);
  });
});

describe('GET /api/registrations/[id]/token', () => {
  const PAID = eventRow({ fee_amount: 850 });
  const tokenRow = (overrides: Record<string, unknown> = {}) =>
    record({ checkin_token_encrypted: encryptCheckinToken('raw-token-123'), ...overrides } as never);
  const get = (id = REG_A, query = '') =>
    token.GET(jsonRequest(`/api/registrations/${id}/token${query}`), routeParams({ id }));

  it('refuses until the fee is paid or waived, then returns the token with no-store', async () => {
    const pending = { id: 'p', payment_code: 'X', status: 'pending', note: '', amount_due: 850, amount_paid: 0 };
    useDb(registrationsDb({ viewer: STUDENT_A, rows: [tokenRow({ event: PAID, payment: pending })] }));
    mockSession(A);
    const refused = await get();
    expect(refused.status).toBe(403);
    expect((await refused.json()).error).toBe('Ücret onayı verilmeden geçiş kartı açılamaz');

    for (const status of ['paid', 'waived']) {
      useDb(registrationsDb({ viewer: STUDENT_A, rows: [tokenRow({ event: PAID, payment: { ...pending, status } })] }));
      const ok = await get();
      expect(ok.status).toBe(200);
      expect(ok.headers.get('Cache-Control')).toBe('no-store');
      expect(await ok.json()).toEqual({
        token: 'raw-token-123',
        registrationId: REG_A,
        registrationNo: 'ABN-2027-000001',
        manualCode: 'EMS-AAAAA2',
        eventId: EVENT_ID,
        checkCard: { index: 0, total: 2, completed: false, name: 'Otobüs', id: CARD_1 },
      });
    }
  });

  it('follows check_card_index and hides the token once every card is done', async () => {
    useDb(registrationsDb({ viewer: STUDENT_A, rows: [tokenRow({ check_card_index: 1 })] }));
    mockSession(A);
    expect((await (await get()).json()).checkCard).toEqual({ index: 1, total: 2, completed: false, name: 'Etkinlik alanı', id: CARD_2 });

    useDb(registrationsDb({ viewer: STUDENT_A, rows: [tokenRow({ check_card_index: 5 })] }));
    const done = await (await get()).json();
    expect(done).toMatchObject({ token: null, manualCode: null, checkCard: { index: 2, total: 2, completed: true, name: null } });
  });

  it('an event without check cards uses the default "Giriş" card', async () => {
    useDb(registrationsDb({ viewer: STUDENT_A, rows: [tokenRow({ event: eventRow({ event_check_cards: [] } as never) })] }));
    mockSession(A);
    expect((await (await get()).json()).checkCard).toMatchObject({ total: 1, name: 'Giriş' });
  });

  it('other student 404, cancelled 400, wrong event 400', async () => {
    useDb(registrationsDb({ viewer: STUDENT_B, asAdmin: true, rows: [tokenRow()] }));
    mockSession(B);
    expect((await get()).status).toBe(404);

    useDb(registrationsDb({ viewer: STUDENT_A, rows: [tokenRow({ status: 'cancelled' })] }));
    mockSession(A);
    expect((await get()).status).toBe(400);

    useDb(registrationsDb({ viewer: STUDENT_A, rows: [tokenRow()] }));
    expect((await get(REG_A, '?eventId=bbbbbbbb-0000-4000-8000-000000000009')).status).toBe(400);
  });
});
