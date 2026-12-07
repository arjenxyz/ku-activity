import { describe, expect, it } from 'vitest';
import { POST } from '@/app/api/check-in/route';
import { GET as listEvents } from '@/app/api/check-in/events/route';
import { hashCheckinToken } from '@/lib/checkin-token';
import { parseCheckinInput, parseCheckinRpc, toCheckinResponse } from '@/lib/data/checkin';
import { jsonRequest, makeSession, mockSession, readJson, SESSIONS } from '../helpers';
import { rpcError, useFakeDb } from './fake-db';

const EVENT_A = '0b8f4c1e-2d6a-4f3b-9c1e-2d6a4f3b9c1e';
const EVENT_B = '1c9f4c1e-2d6a-4f3b-9c1e-2d6a4f3b9c1e';
const DAY_A = 'aaaaaaaa-0000-4000-8000-000000000001';
const STAFF_A = makeSession('staff', '11111111-0000-4000-8000-000000000001', 'Görevli A');
const ADMIN = makeSession('admin', '22222222-0000-4000-8000-000000000002', 'Yönetici');
const TOKEN = 'A'.repeat(43);

function eventRow(id: string, slug: string, status = 'registration_open') {
  return {
    id,
    slug,
    title: `Etkinlik ${slug}`,
    description: '',
    location: 'Salon',
    starts_at: '2027-05-12T06:00:00+00:00',
    ends_at: '2027-05-12T15:00:00+00:00',
    capacity: 50,
    status,
    registration_deadline: null,
    registration_prefix: 'EVT',
    registration_seq: 0,
    fee_amount: 0,
    payment_iban: null,
    planning: {},
    created_at: '2026-01-01T00:00:00+00:00',
    updated_at: '2026-01-01T00:00:00+00:00',
    created_by: null,
    event_days: [{ id: DAY_A, title: 'Cumartesi', day_date: '2027-05-12', sort_order: 0 }],
    event_activities: [],
    event_check_cards: [
      { id: 'cc-1', name: 'Otobüs', sort_order: 0 },
      { id: 'cc-2', name: 'Etkinlik alanı', sort_order: 1 },
    ],
  };
}

const RPC_OK = {
  duplicate: false,
  completed: false,
  registration_id: 'reg-1',
  registration_no: 'EVT-000001',
  owner_name: 'Ayşe Yılmaz',
  event_title: 'Etkinlik a',
  day_id: DAY_A,
  checked_in_at: '2027-05-12T07:00:00+00:00',
  check_card_id: 'cc-1',
  check_card_name: 'Otobüs',
  next_check_card_name: 'Etkinlik alanı',
};

/**
 * Fake database where STAFF_A is assigned to event A only. `record_checkin` mimics the RPC's
 * permission rule (admin or assigned staff) and returns `result` otherwise.
 */
function setup(caller: { role: string; userId: string }, result: () => { data: unknown; error: unknown }) {
  const isAdmin = caller.role === 'admin';
  const assignments =
    caller.userId === STAFF_A.userId ? [{ event_id: EVENT_A, events: { slug: 'a' } }] : [];
  return useFakeDb({
    tables: {
      events: [eventRow(EVENT_A, 'a'), eventRow(EVENT_B, 'b'), eventRow('d', 'draft', 'draft')],
      event_staff_assignments: isAdmin ? [] : assignments,
    },
    rpcs: {
      event_seat_counts: () => ({ data: [], error: null }),
      record_checkin: (args) => {
        const allowed = isAdmin || assignments.some((row) => row.event_id === args.p_event_id);
        return allowed ? result() : rpcError('FORBIDDEN');
      },
    },
  });
}

function scan(body: Record<string, unknown>) {
  return POST(jsonRequest('/api/check-in', 'POST', body));
}

describe('POST /api/check-in', () => {
  it('rejects anonymous callers and students', async () => {
    mockSession(null);
    expect((await scan({ token: TOKEN, eventId: EVENT_A })).status).toBe(401);
    mockSession(SESSIONS.student);
    expect((await scan({ token: TOKEN, eventId: EVENT_A })).status).toBe(403);
  });

  it('validates the token before touching the database', async () => {
    mockSession(STAFF_A);
    const calls = setup(STAFF_A, () => ({ data: RPC_OK, error: null }));
    const response = await scan({ token: 'not a token', eventId: EVENT_A });
    expect(response.status).toBe(400);
    expect(await readJson(response)).toEqual({ error: 'Geçersiz QR veya manuel kod' });
    expect((await scan({ token: TOKEN })).status).toBe(400);
    expect(calls.rpc).toHaveLength(0);
  });

  it('refuses legacy demo sessions', async () => {
    mockSession(SESSIONS.staff);
    expect((await scan({ token: TOKEN, eventId: EVENT_A })).status).toBe(403);
  });

  it('lets assigned staff scan event A and sends only the token hash', async () => {
    mockSession(STAFF_A);
    const calls = setup(STAFF_A, () => ({ data: RPC_OK, error: null }));
    const response = await scan({ token: TOKEN, eventId: EVENT_A });
    expect(response.status).toBe(200);
    expect(await readJson(response)).toEqual({
      ok: true,
      duplicate: false,
      completed: false,
      registrationNo: 'EVT-000001',
      name: 'Ayşe Yılmaz',
      eventTitle: 'Etkinlik a',
      dayLabel: 'Cumartesi',
      checkedInAt: '2027-05-12T07:00:00+00:00',
      checkCardName: 'Otobüs',
      nextCheckCardName: 'Etkinlik alanı',
      message: '“Otobüs” kaydedildi · sıradaki: Etkinlik alanı',
    });
    const rpc = calls.rpc.find((call) => call.name === 'record_checkin');
    expect(rpc?.args).toEqual({
      p_event_id: EVENT_A,
      p_token_hash: hashCheckinToken(TOKEN),
      p_manual_code: null,
      p_day_id: null,
    });
    expect(JSON.stringify(rpc?.args)).not.toContain(TOKEN);
  });

  it('accepts the event slug and a normalised manual code', async () => {
    mockSession(STAFF_A);
    const calls = setup(STAFF_A, () => ({ data: RPC_OK, error: null }));
    const response = await scan({ token: ' ems-7f3a9c ', eventId: 'a', dayId: DAY_A });
    expect(response.status).toBe(200);
    expect(calls.rpc.find((call) => call.name === 'record_checkin')?.args).toMatchObject({
      p_event_id: EVENT_A,
      p_token_hash: null,
      p_manual_code: 'EMS-7F3A9C',
      p_day_id: DAY_A,
    });
  });

  it('returns 403 in Turkish when staff scans an unassigned event', async () => {
    mockSession(STAFF_A);
    const calls = setup(STAFF_A, () => ({ data: RPC_OK, error: null }));
    const response = await scan({ token: TOKEN, eventId: EVENT_B });
    expect(response.status).toBe(403);
    expect(await readJson(response)).toEqual({ error: 'Bu etkinliğe atanmadın' });
    expect(calls.rpc.filter((call) => call.name === 'record_checkin')).toHaveLength(0);
  });

  it('maps an RPC FORBIDDEN (assignment removed meanwhile) to the same message', async () => {
    mockSession(STAFF_A);
    setup(STAFF_A, () => rpcError('FORBIDDEN'));
    const response = await scan({ token: TOKEN, eventId: EVENT_A });
    expect(response.status).toBe(403);
    expect(await readJson(response)).toMatchObject({ error: 'Bu etkinliğe atanmadın', code: 'FORBIDDEN' });
  });

  it('lets an admin scan both events', async () => {
    mockSession(ADMIN);
    setup(ADMIN, () => ({ data: RPC_OK, error: null }));
    expect((await scan({ token: TOKEN, eventId: EVENT_A })).status).toBe(200);
    expect((await scan({ token: TOKEN, eventId: EVENT_B })).status).toBe(200);
  });

  it('blocks an unpaid fee with the Turkish message', async () => {
    mockSession(ADMIN);
    setup(ADMIN, () => rpcError('FEE_NOT_CLEARED'));
    const response = await scan({ token: TOKEN, eventId: EVENT_A });
    expect(response.status).toBe(409);
    expect(await readJson(response)).toEqual({
      error: 'Ücret onayı olmadan giriş yapılamaz.',
      code: 'FEE_NOT_CLEARED',
    });
  });

  it.each([
    ['NOT_FOUND', 404, 'QR veya manuel kod bulunamadı'],
    ['WRONG_EVENT', 400, 'Bu kod bu etkinliğe ait değil.'],
    ['REGISTRATION_CANCELLED', 409, 'Kayıt iptal edilmiş.'],
    ['INVALID_DAY', 400, 'Geçersiz gün seçimi.'],
    ['DAY_REQUIRED', 400, 'Gün seçmelisin.'],
  ])('maps %s', async (code, status, message) => {
    mockSession(ADMIN);
    setup(ADMIN, () => rpcError(code));
    const response = await scan({ token: TOKEN, eventId: EVENT_A });
    expect(response.status).toBe(status);
    expect(await readJson(response)).toEqual({ error: message, code });
  });

  it('answers 404 for an unknown event', async () => {
    mockSession(ADMIN);
    useFakeDb({ tables: { events: [] } });
    const response = await scan({ token: TOKEN, eventId: EVENT_A });
    expect(response.status).toBe(404);
    expect(await readJson(response)).toEqual({ error: 'Etkinlik bulunamadı' });
  });

  it('hides raw database errors', async () => {
    mockSession(ADMIN);
    setup(ADMIN, () => ({ data: null, error: { code: 'XX000', message: 'secret internals' } }));
    const response = await scan({ token: TOKEN, eventId: EVENT_A });
    expect(response.status).toBe(500);
    expect(JSON.stringify(await readJson(response))).not.toContain('internals');
  });
});

describe('response mapping', () => {
  const event = { title: 'Etkinlik', days: [{ id: DAY_A, label: 'Cumartesi', date: '', dateIso: '' }] };

  it.each([
    [{ duplicate: false, completed: false }, '“Otobüs” kaydedildi · sıradaki: Etkinlik alanı'],
    [{ duplicate: true, completed: false }, '“Otobüs” zaten okutulmuş'],
    [{ duplicate: false, completed: true, next_check_card_name: null }, '“Otobüs” kaydedildi · tüm kartlar tamam'],
    [{ duplicate: true, completed: true, next_check_card_name: null }, 'Tüm geçiş kartları tamamlandı'],
  ])('%o → %s', (flags, message) => {
    const mapped = toCheckinResponse(parseCheckinRpc({ ...RPC_OK, ...flags }), event);
    expect(mapped.message).toBe(message);
    expect(mapped.duplicate).toBe(flags.duplicate);
    expect(mapped.completed).toBe(flags.completed);
  });

  it('copes with missing fields and unknown days', () => {
    const mapped = toCheckinResponse(parseCheckinRpc({ day_id: 'other' }), event);
    expect(mapped).toMatchObject({
      dayLabel: null,
      eventTitle: 'Etkinlik',
      checkCardName: null,
      message: 'Check-in kaydedildi',
    });
  });

  it('classifies input', () => {
    expect(parseCheckinInput('')).toBeNull();
    expect(parseCheckinInput('<script>')).toBeNull();
    expect(parseCheckinInput('ems-7f3a9c')).toEqual({ tokenHash: null, manualCode: 'EMS-7F3A9C' });
    expect(parseCheckinInput(` ${TOKEN} `)).toEqual({ tokenHash: hashCheckinToken(TOKEN), manualCode: null });
  });
});

describe('GET /api/check-in/events', () => {
  it('is staff/admin only', async () => {
    mockSession(null);
    expect((await listEvents()).status).toBe(401);
    mockSession(SESSIONS.student);
    expect((await listEvents()).status).toBe(403);
  });

  it('lists only assigned events for staff', async () => {
    mockSession(STAFF_A);
    const calls = setup(STAFF_A, () => ({ data: RPC_OK, error: null }));
    const body = await readJson<{ events: Array<{ id: string; slug: string; days: unknown[] }> }>(await listEvents());
    expect(body.events.map((event) => event.id)).toEqual([EVENT_A]);
    expect(body.events[0]).toMatchObject({ slug: 'a', registeredCount: 0, seatsLeft: 50 });
    expect(calls.from.find((call) => call.table === 'event_staff_assignments')?.filters).toEqual([
      ['profile_id', STAFF_A.userId],
    ]);
  });

  it('returns an empty list for staff without assignments', async () => {
    const other = makeSession('staff', '33333333-0000-4000-8000-000000000003');
    mockSession(other);
    setup(other, () => ({ data: RPC_OK, error: null }));
    expect(await readJson(await listEvents())).toEqual({ events: [] });
  });

  it('lists every non-draft, non-archived event for admins', async () => {
    mockSession(ADMIN);
    setup(ADMIN, () => ({ data: RPC_OK, error: null }));
    const body = await readJson<{ events: Array<{ id: string }> }>(await listEvents());
    expect(body.events.map((event) => event.id)).toEqual([EVENT_A, EVENT_B]);
  });
});
