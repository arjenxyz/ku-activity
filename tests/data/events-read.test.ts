import { describe, expect, it } from 'vitest';
import type { Db } from '@/lib/data/db';
import {
  dayDateToIso,
  formatTrDateIstanbul,
  getEventByIdOrSlug,
  listVisibleEvents,
  toCatalogEvent,
  type EventRowWithChildren,
} from '@/lib/data/events-read';

const EVENT_ID = '0b8f4c1e-2d6a-4f3b-9c1e-2d6a4f3b9c1e';
const D1 = 'aaaaaaaa-0000-4000-8000-000000000001';
const D2 = 'aaaaaaaa-0000-4000-8000-000000000002';

function makeRow(overrides: Partial<EventRowWithChildren> = {}): EventRowWithChildren {
  return {
    id: EVENT_ID,
    slug: 'abana-2027',
    title: 'Abana 2027',
    description: 'Sahil gezisi',
    location: 'Abana',
    starts_at: '2027-05-12T06:00:00+00:00',
    ends_at: '2027-05-14T15:00:00+00:00',
    capacity: 120,
    status: 'registration_open',
    registration_deadline: '2027-05-01T20:59:59+00:00',
    registration_prefix: 'ABN-2027',
    registration_seq: 0,
    fee_amount: 850,
    payment_iban: 'tr33 0006 1005',
    planning: {
      pricing: { feeAmount: 999, paymentIban: 'TR00 WRONG', feeNotes: 'Not', includes: ['Otobüs'] },
    },
    created_at: '2026-01-01T00:00:00+00:00',
    updated_at: '2026-01-01T00:00:00+00:00',
    created_by: null,
    payment_deadline_hours: 72,
    auto_complete: true,
    status_override: null,
    // Deliberately out of order: the mapper must sort by sort_order.
    event_days: [
      { id: D2, title: 'Gün 2', day_date: '2027-05-13', sort_order: 1 },
      { id: D1, title: null, day_date: '2027-05-12', sort_order: 0 },
    ],
    event_activities: [
      { id: 'act-3', event_day_id: D2, title: 'Kültür gezisi', starts_at: null, starts_at_label: '10:00', sort_order: 0 },
      { id: 'act-2', event_day_id: D1, title: 'Sahil yürüyüşü', starts_at: '2027-05-12T12:00:00+00:00', starts_at_label: null, sort_order: 1 },
      { id: 'act-1', event_day_id: D1, title: 'Kalkış', starts_at: null, starts_at_label: '08:00', sort_order: 0 },
    ],
    event_check_cards: [
      { id: 'cc-2', name: 'Etkinlik alanı', sort_order: 1 },
      { id: 'cc-1', name: 'Otobüs', sort_order: 0 },
    ],
    ...overrides,
  };
}

describe('toCatalogEvent', () => {
  it('maps days in order with Istanbul dates', () => {
    const event = toCatalogEvent(makeRow());
    expect(event.days).toEqual([
      { id: D1, label: 'Gün 1', date: '12 Mayıs 2027', dateIso: '2027-05-12T00:00:00+03:00' },
      { id: D2, label: 'Gün 2', date: '13 Mayıs 2027', dateIso: '2027-05-13T00:00:00+03:00' },
    ]);
  });

  it('orders activities by day then sort_order and keeps labels', () => {
    const event = toCatalogEvent(makeRow());
    expect(event.activities).toEqual([
      { id: 'act-1', dayId: D1, title: 'Kalkış', startsAt: '08:00' },
      { id: 'act-2', dayId: D1, title: 'Sahil yürüyüşü', startsAt: '15:00' },
      { id: 'act-3', dayId: D2, title: 'Kültür gezisi', startsAt: '10:00' },
    ]);
  });

  it('orders check cards by sort_order', () => {
    expect(toCatalogEvent(makeRow()).checkCards).toEqual([
      { id: 'cc-1', name: 'Otobüs' },
      { id: 'cc-2', name: 'Etkinlik alanı' },
    ]);
  });

  it('takes pricing from the columns, not planning JSON', () => {
    const event = toCatalogEvent(makeRow());
    expect(event.planning.pricing.feeAmount).toBe(850);
    expect(event.planning.pricing.paymentIban).toBe('TR33 0006 1005');
    expect(event.planning.pricing.feeNotes).toBe('Not');

    const free = toCatalogEvent(makeRow({ fee_amount: 0, payment_iban: null, planning: {} }));
    expect(free.planning.pricing.feeAmount).toBeNull();
    expect(free.planning.pricing.paymentIban).toBe('');
  });

  it('maps scalar fields, statuses and nulls', () => {
    const event = toCatalogEvent(makeRow());
    expect(event).toMatchObject({
      id: EVENT_ID,
      startsAt: '12 Mayıs 2027',
      endsAt: '14 Mayıs 2027',
      startsAtIso: '2027-05-12T06:00:00+00:00',
      capacity: 120,
      status: 'registration_open',
      statusLabel: 'Kayıt açık',
      registrationPrefix: 'ABN-2027',
      assignedToStaff: false,
    });
    expect(toCatalogEvent(makeRow({ status: 'draft' })).statusLabel).toBe('Taslak');
    expect(toCatalogEvent(makeRow({ status: 'archived' })).statusLabel).toBe('Arşiv');
    const empty = toCatalogEvent(
      makeRow({ description: null, location: null, registration_deadline: null, capacity: null, event_days: null, event_activities: null, event_check_cards: null })
    );
    expect(empty).toMatchObject({ description: '', location: '', registrationDeadlineIso: '', capacity: 0, days: [], activities: [], checkCards: [] });
  });

  it('keeps the Istanbul calendar date near midnight regardless of server time zone', () => {
    // 00:30 Istanbul on 1 June is 21:30 UTC on 31 May.
    expect(formatTrDateIstanbul('2027-05-31T21:30:00Z')).toBe('1 Haziran 2027');
    expect(formatTrDateIstanbul(dayDateToIso('2027-06-01'))).toBe('1 Haziran 2027');
    expect(formatTrDateIstanbul('')).toBe('');
  });
});

type Call = { method: string; args: unknown[] };

/** Minimal chainable mock of the PostgREST builder. */
function mockDb(result: { data: unknown; error: unknown }, counts: Array<{ event_id: string; registered_count: number }>) {
  const calls: Call[] = [];
  const rpcCalls: Call[] = [];
  const builder: Record<string, unknown> = {};
  for (const method of ['select', 'order', 'eq']) {
    builder[method] = (...args: unknown[]) => {
      calls.push({ method, args });
      return builder;
    };
  }
  builder.maybeSingle = async () => {
    calls.push({ method: 'maybeSingle', args: [] });
    return result;
  };
  builder.then = (resolve: (value: unknown) => unknown, reject: (e: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  const db = {
    from: (table: string) => {
      calls.push({ method: 'from', args: [table] });
      return builder;
    },
    rpc: async (fn: string, args: unknown) => {
      rpcCalls.push({ method: fn, args: [args] });
      return { data: counts, error: null };
    },
  } as unknown as Db;
  return { db, calls, rpcCalls };
}

describe('listVisibleEvents', () => {
  it('runs one nested query and one seat-count RPC for the whole list', async () => {
    const other = makeRow({ id: 'bbbbbbbb-0000-4000-8000-000000000002', slug: 'b', capacity: 10 });
    const { db, calls, rpcCalls } = mockDb({ data: [makeRow(), other], error: null }, [
      { event_id: EVENT_ID, registered_count: 20 },
      { event_id: other.id, registered_count: 12 },
    ]);
    const events = await listVisibleEvents(db);
    expect(calls.filter((c) => c.method === 'from')).toEqual([{ method: 'from', args: ['events'] }]);
    expect(String(calls.find((c) => c.method === 'select')?.args[0])).toContain('event_days(');
    expect(calls.find((c) => c.method === 'order')?.args).toEqual(['starts_at', { ascending: true }]);
    expect(rpcCalls).toEqual([{ method: 'event_seat_counts', args: [{ p_event_ids: [EVENT_ID, other.id] }] }]);
    expect(events.map((e) => [e.slug, e.feeAmount, e.registeredCount, e.seatsLeft])).toEqual([
      ['abana-2027', 850, 20, 100],
      ['b', 850, 12, 0],
    ]);
  });

  it('throws the PostgrestError for dataErrorResponse', async () => {
    const error = { code: '42501', message: 'permission denied' };
    const { db } = mockDb({ data: null, error }, []);
    await expect(listVisibleEvents(db)).rejects.toBe(error);
  });

  it('skips the RPC when there are no events', async () => {
    const { db, rpcCalls } = mockDb({ data: [], error: null }, []);
    expect(await listVisibleEvents(db)).toEqual([]);
    expect(rpcCalls).toHaveLength(0);
  });
});

describe('getEventByIdOrSlug', () => {
  it('filters by id for a UUID and by slug otherwise', async () => {
    const byId = mockDb({ data: makeRow(), error: null }, [{ event_id: EVENT_ID, registered_count: 3 }]);
    const event = await getEventByIdOrSlug(byId.db, EVENT_ID);
    expect(byId.calls.find((c) => c.method === 'eq')?.args).toEqual(['id', EVENT_ID]);
    expect(event?.seatsLeft).toBe(117);

    const bySlug = mockDb({ data: makeRow(), error: null }, []);
    const event2 = await getEventByIdOrSlug(bySlug.db, 'abana-2027');
    expect(bySlug.calls.find((c) => c.method === 'eq')?.args).toEqual(['slug', 'abana-2027']);
    expect(event2?.registeredCount).toBe(0);
  });

  it('returns null when RLS hides the event or the key is empty', async () => {
    const { db } = mockDb({ data: null, error: null }, []);
    expect(await getEventByIdOrSlug(db, 'gizli')).toBeNull();
    expect(await getEventByIdOrSlug(db, '  ')).toBeNull();
  });
});
