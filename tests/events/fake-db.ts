import { vi } from 'vitest';
import type { Db } from '@/lib/data/db';

type Result = { data: unknown; error: unknown };

/**
 * Minimal Db double. `tables[name]` is what a query on that table resolves to (list or single row);
 * `rpc` answers by function name. Calls are recorded for assertions.
 */
export function fakeDb(options: {
  tables?: Record<string, Result>;
  rpc?: Record<string, Result>;
} = {}) {
  const calls: Array<{ table: string; op: string; args: unknown[] }> = [];
  const from = vi.fn((table: string) => {
    const result = options.tables?.[table] ?? { data: [], error: null };
    const query: Record<string, unknown> = {};
    for (const op of ['select', 'eq', 'neq', 'in', 'like', 'order', 'limit', 'update', 'insert', 'delete']) {
      query[op] = (...args: unknown[]) => {
        calls.push({ table, op, args });
        return query;
      };
    }
    query.maybeSingle = async () => {
      const data = Array.isArray(result.data) ? (result.data[0] ?? null) : result.data;
      return { data, error: result.error };
    };
    query.then = (resolve: (value: Result) => unknown) => resolve(result);
    return query;
  });
  const rpc = vi.fn(async (name: string, _args?: unknown) => options.rpc?.[name] ?? { data: null, error: null });
  const db = { from, rpc, auth: { getUser: async () => ({ data: { user: null }, error: null }) } };
  return { db: db as unknown as Db, from, rpc, calls };
}

export const EVENT_ID = '0b8f4c1e-2d6a-4f3b-9c1e-2d6a4f3b9c1e';
export const DAY_1 = 'aaaaaaaa-0000-4000-8000-000000000001';
export const DAY_2 = 'aaaaaaaa-0000-4000-8000-000000000002';
export const ACT_1 = 'bbbbbbbb-0000-4000-8000-000000000001';
export const CARD_1 = 'cccccccc-0000-4000-8000-000000000001';

/** A valid form body: 2 days, 3 activities, 2 check cards, a fee. */
export function formBody(overrides: Record<string, unknown> = {}) {
  return {
    title: 'Abana Gezisi',
    description: 'Sahil gezisi',
    location: 'Abana',
    startsAtIso: '2027-05-12T06:00:00.000Z',
    endsAtIso: '2027-05-13T15:00:00.000Z',
    capacity: 120,
    status: 'registration_open',
    registrationDeadlineIso: '2027-05-01T20:59:00.000Z',
    registrationPrefix: 'ABN-2027',
    days: [
      { label: 'Gün 1', dateIso: '2027-05-12T06:00:00.000Z' },
      { label: 'Gün 2', dateIso: '2027-05-13T06:00:00.000Z' },
    ],
    activities: [
      { dayIndex: 0, title: 'Kalkış', startsAt: '08:00' },
      { dayIndex: 0, title: 'Sahil yürüyüşü', startsAt: '15:00' },
      { dayIndex: 1, title: 'Dönüş', startsAt: '' },
    ],
    checkCards: [{ name: 'Otobüs' }, { name: 'Etkinlik alanı' }],
    planning: { pricing: { feeAmount: 850, paymentIban: 'tr33 0006  1005', includes: [] } },
    ...overrides,
  };
}
