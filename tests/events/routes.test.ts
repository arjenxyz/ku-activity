import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createClient } from '@/utils/supabase/server';
import { jsonRequest, makeSession, mockSession, routeParams, SESSIONS } from '../helpers';
import * as adminEvents from '@/app/api/admin/events/route';
import * as deleteChallenge from '@/app/api/admin/events/delete-challenge/route';
import * as publicEvents from '@/app/api/events/route';
import * as publicEvent from '@/app/api/events/[id]/route';
import { issueDeleteChallenge } from '@/lib/events/delete-challenge';
import { EVENT_ID, fakeDb, formBody } from './fake-db';

const ADMIN = makeSession('admin', '00000000-0000-4000-8000-0000000000aa', 'Yönetici');
const URL = 'http://localhost/api/admin/events';

const EVENT_ROW = {
  id: EVENT_ID,
  slug: 'abana-gezisi',
  title: 'Abana Gezisi',
  description: '',
  location: 'Abana',
  starts_at: '2027-05-12T06:00:00+00:00',
  ends_at: '2027-05-13T15:00:00+00:00',
  capacity: 120,
  status: 'registration_open',
  registration_deadline: null,
  registration_prefix: 'ABN-2027',
  registration_seq: 0,
  fee_amount: 850,
  payment_iban: null,
  planning: {},
  created_at: '',
  updated_at: '',
  created_by: null,
  event_days: [],
  event_activities: [],
  event_check_cards: [],
};

function useDb(fake: ReturnType<typeof fakeDb>) {
  vi.mocked(createClient).mockImplementation((async () => fake.db) as unknown as typeof createClient);
  return fake;
}

beforeEach(() => vi.stubEnv('EVENT_DELETE_SECRET', 'test-only-event-delete-secret-0123456789'));
afterEach(() => {
  vi.mocked(createClient).mockReset();
});

describe('public event routes', () => {
  it('GET /api/events returns { events } with counts from Supabase', async () => {
    useDb(
      fakeDb({
        tables: { events: { data: [EVENT_ROW], error: null } },
        rpc: { event_seat_counts: { data: [{ event_id: EVENT_ID, registered_count: 20 }], error: null } },
      })
    );
    mockSession(null);
    const res = await publicEvents.GET();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { events: Array<Record<string, unknown>> };
    expect(body.events[0]).toMatchObject({ id: EVENT_ID, slug: 'abana-gezisi', registeredCount: 20, seatsLeft: 100 });
  });

  it('GET /api/events/[id] accepts a slug and 404s when RLS hides the event', async () => {
    const fake = useDb(fakeDb({ tables: { events: { data: [EVENT_ROW], error: null } } }));
    const ok = await publicEvent.GET(new Request('http://localhost/api/events/abana-gezisi'), routeParams({ id: 'abana-gezisi' }));
    expect(ok.status).toBe(200);
    expect(fake.calls).toContainEqual({ table: 'events', op: 'eq', args: ['slug', 'abana-gezisi'] });

    useDb(fakeDb({ tables: { events: { data: null, error: null } } }));
    const missing = await publicEvent.GET(new Request('http://localhost/api/events/taslak'), routeParams({ id: 'taslak' }));
    expect(missing.status).toBe(404);
  });

  it('database errors never leak raw messages', async () => {
    useDb(fakeDb({ tables: { events: { data: null, error: { code: 'XX000', message: 'secret internals' } } } }));
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await publicEvents.GET();
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain('secret internals');
    spy.mockRestore();
  });
});

describe('POST/PATCH /api/admin/events', () => {
  it.each([
    ['anon', null, 401],
    ['student', SESSIONS.student, 403],
    ['staff', SESSIONS.staff, 403],
  ] as const)('refuses %s', async (_name, session, status) => {
    const fake = useDb(fakeDb());
    mockSession(session);
    const res = await adminEvents.POST(jsonRequest(URL, 'POST', formBody()));
    expect(res.status).toBe(status);
    expect(fake.rpc).not.toHaveBeenCalled();
  });

  it('refuses a legacy demo admin after validation', async () => {
    const fake = useDb(fakeDb());
    mockSession(SESSIONS.admin);
    expect((await adminEvents.POST(jsonRequest(URL, 'POST', formBody()))).status).toBe(403);
    expect(fake.rpc).not.toHaveBeenCalled();
  });

  it('creates through admin_save_event and returns 201 with the event', async () => {
    const fake = useDb(
      fakeDb({
        tables: { events: { data: [EVENT_ROW], error: null } },
        rpc: { admin_save_event: { data: EVENT_ID, error: null } },
      })
    );
    mockSession(ADMIN);
    const res = await adminEvents.POST(jsonRequest(URL, 'POST', { ...formBody(), assignedToStaff: true }));
    expect(res.status).toBe(201);
    expect(((await res.json()) as { event: { id: string } }).event.id).toBe(EVENT_ID);
    const payload = (fake.rpc.mock.calls[0][1] as { p_payload: Record<string, unknown> }).p_payload;
    expect(payload).not.toHaveProperty('assignedToStaff');
  });

  it('answers 400 with a Turkish message for invalid input', async () => {
    useDb(fakeDb());
    mockSession(ADMIN);
    const res = await adminEvents.POST(jsonRequest(URL, 'POST', formBody({ capacity: 0 })));
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toMatch(/Kontenjan/);
  });

  it('maps FEE_LOCKED and IN_USE to their Turkish messages', async () => {
    mockSession(ADMIN);
    useDb(fakeDb({ rpc: { admin_save_event: { data: null, error: { code: 'P0001', message: 'FEE_LOCKED' } } } }));
    let res = await adminEvents.PATCH(jsonRequest(URL, 'PATCH', { id: EVENT_ID, ...formBody() }));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'Kayıt alınmış bir etkinliğin ücreti değiştirilemez.', code: 'FEE_LOCKED' });

    useDb(fakeDb({ rpc: { admin_save_event: { data: null, error: { code: 'P0001', message: 'IN_USE' } } } }));
    res = await adminEvents.PATCH(jsonRequest(URL, 'PATCH', { id: EVENT_ID, ...formBody() }));
    expect(await res.json()).toEqual({ error: 'Bu gün/aktivite/kart kayıtlarda kullanılıyor, silinemez.', code: 'IN_USE' });
  });

  it('status-only PATCH updates just the status', async () => {
    const fake = useDb(fakeDb({ tables: { events: { data: [EVENT_ROW], error: null } } }));
    mockSession(ADMIN);
    const res = await adminEvents.PATCH(jsonRequest(URL, 'PATCH', { id: EVENT_ID, status: 'completed' }));
    expect(res.status).toBe(200);
    expect(fake.calls).toContainEqual({ table: 'events', op: 'update', args: [{ status: 'completed' }] });
    expect(fake.rpc).not.toHaveBeenCalledWith('admin_save_event', expect.anything());
  });

  it('status-only PATCH rejects an unknown status', async () => {
    useDb(fakeDb());
    mockSession(ADMIN);
    const res = await adminEvents.PATCH(jsonRequest(URL, 'PATCH', { id: EVENT_ID, status: 'gone' }));
    expect(res.status).toBe(400);
  });
});

describe('delete flow', () => {
  it('delete-challenge returns { code, challenge } for an existing event', async () => {
    useDb(fakeDb({ tables: { events: { data: [EVENT_ROW], error: null } } }));
    mockSession(ADMIN);
    const res = await deleteChallenge.POST(jsonRequest(`${URL}/delete-challenge`, 'POST', { id: 'abana-gezisi' }));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { code: string; challenge: string; eventId: string };
    expect(body.code).toMatch(/^\d{6}$/);
    expect(body.challenge).toMatch(/^\d+\.[A-Za-z0-9_-]+$/);
    expect(body.eventId).toBe(EVENT_ID);
  });

  it('delete-challenge answers 500 without EVENT_DELETE_SECRET', async () => {
    vi.stubEnv('EVENT_DELETE_SECRET', '');
    useDb(fakeDb({ tables: { events: { data: [EVENT_ROW], error: null } } }));
    mockSession(ADMIN);
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await deleteChallenge.POST(jsonRequest(`${URL}/delete-challenge`, 'POST', { id: EVENT_ID }));
    expect(res.status).toBe(500);
    spy.mockRestore();
  });

  it('deletes with a valid code', async () => {
    const fake = useDb(fakeDb());
    mockSession(ADMIN);
    const { code, challenge } = issueDeleteChallenge(EVENT_ID);
    const res = await adminEvents.DELETE(jsonRequest(URL, 'DELETE', { id: EVENT_ID, confirmCode: code, challenge }));
    expect(res.status).toBe(200);
    expect(fake.rpc).toHaveBeenCalledWith('admin_delete_event', { p_event_id: EVENT_ID });
  });

  it('refuses a wrong code without touching the database', async () => {
    const fake = useDb(fakeDb());
    mockSession(ADMIN);
    const { code, challenge } = issueDeleteChallenge(EVENT_ID);
    const wrong = code === '111111' ? '222222' : '111111';
    const res = await adminEvents.DELETE(jsonRequest(URL, 'DELETE', { id: EVENT_ID, confirmCode: wrong, challenge }));
    expect(res.status).toBe(400);
    expect(fake.rpc).not.toHaveBeenCalled();
  });

  it('refuses an expired code', async () => {
    useDb(fakeDb());
    mockSession(ADMIN);
    const { code, challenge } = issueDeleteChallenge(EVENT_ID, Date.now() - 6 * 60 * 1000);
    const res = await adminEvents.DELETE(jsonRequest(URL, 'DELETE', { id: EVENT_ID, confirmCode: code, challenge }));
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toMatch(/süresi doldu/);
  });

  it('suggests "Tamamlandı" when the event has payments', async () => {
    useDb(fakeDb({ rpc: { admin_delete_event: { data: null, error: { code: 'P0001', message: 'HAS_PAYMENTS' } } } }));
    mockSession(ADMIN);
    const { code, challenge } = issueDeleteChallenge(EVENT_ID);
    const res = await adminEvents.DELETE(jsonRequest(URL, 'DELETE', { id: EVENT_ID, confirmCode: code, challenge }));
    expect(res.status).toBe(409);
    const body = (await res.json()) as { error: string; code: string };
    expect(body.code).toBe('HAS_PAYMENTS');
    expect(body.error).toContain('Tamamlandı');
  });

  it('refuses non-admins', async () => {
    useDb(fakeDb());
    mockSession(SESSIONS.student);
    const { code, challenge } = issueDeleteChallenge(EVENT_ID);
    const res = await adminEvents.DELETE(jsonRequest(URL, 'DELETE', { id: EVENT_ID, confirmCode: code, challenge }));
    expect(res.status).toBe(403);
  });
});
