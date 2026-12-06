import { vi } from 'vitest';
import type { Db } from '@/lib/data/db';
import type { RegistrationRecord } from '@/lib/registrations/present';

export const EVENT_ID = '0b8f4c1e-2d6a-4f3b-9c1e-2d6a4f3b9c1e';
export const DAY_1 = 'aaaaaaaa-0000-4000-8000-000000000001';
export const DAY_2 = 'aaaaaaaa-0000-4000-8000-000000000002';
export const CARD_1 = 'cccccccc-0000-4000-8000-000000000001';
export const CARD_2 = 'cccccccc-0000-4000-8000-000000000002';
export const STUDENT_A = '00000000-0000-4000-8000-00000000000a';
export const STUDENT_B = '00000000-0000-4000-8000-00000000000b';
export const ADMIN_ID = '00000000-0000-4000-8000-0000000000aa';

type Row = RegistrationRecord & { checkin_token_encrypted?: string | null };

export function eventRow(overrides: Partial<NonNullable<RegistrationRecord['event']>> = {}) {
  return {
    id: EVENT_ID,
    slug: 'abana-gezisi',
    title: 'Abana Gezisi',
    location: 'Abana',
    fee_amount: 0,
    payment_iban: null,
    planning: {},
    registration_deadline: '2099-01-01T00:00:00+03:00',
    event_days: [
      { id: DAY_1, title: 'Gün 1', day_date: '2027-05-12', sort_order: 0 },
      { id: DAY_2, title: null, day_date: '2027-05-13', sort_order: 1 },
    ],
    event_check_cards: [
      { id: CARD_2, name: 'Etkinlik alanı', sort_order: 1 },
      { id: CARD_1, name: 'Otobüs', sort_order: 0 },
    ],
    ...overrides,
  };
}

export function record(overrides: Partial<Row> = {}): Row {
  return {
    id: '11111111-0000-4000-8000-000000000001',
    event_id: EVENT_ID,
    profile_id: STUDENT_A,
    registration_no: 'ABN-2027-000001',
    logistics: { transport: 'otobus' },
    manual_code: 'EMS-AAAAA2',
    status: 'confirmed',
    check_card_index: 0,
    cancelled_at: null,
    registered_at: '2027-04-01T09:00:00.000Z',
    event: eventRow(),
    registration_selections: [{ event_day_id: DAY_1, event_activity_id: null }],
    payment: null,
    checkin_scans: [],
    ...overrides,
  };
}

type RpcHandler = (args: Record<string, unknown>) => { data: unknown; error: unknown };

/**
 * Db double with RLS-like behaviour: `event_registrations` rows are visible only to their owner
 * (or to everyone when `asAdmin`). Filters `eq(column, value)` are applied. RPCs answer through
 * `rpc[name]`; calls are recorded.
 */
export function registrationsDb(options: {
  viewer: string;
  asAdmin?: boolean;
  rows?: Row[];
  events?: Array<{ id: string; slug: string }>;
  profiles?: Array<{ id: string; full_name: string | null; student_no: string | null }>;
  rpc?: Record<string, RpcHandler>;
}) {
  const state = { rows: [...(options.rows ?? [])] };
  const calls: Array<{ table: string; op: string; args: unknown[] }> = [];

  function source(table: string): Array<Record<string, unknown>> {
    if (table === 'event_registrations') {
      return state.rows.filter((row) => options.asAdmin || row.profile_id === options.viewer) as never;
    }
    if (table === 'events') return (options.events ?? []) as never;
    if (table === 'profiles') {
      return (options.profiles ?? []).filter((row) => options.asAdmin || row.id === options.viewer) as never;
    }
    return [];
  }

  const from = vi.fn((table: string) => {
    const filters: Array<[string, unknown]> = [];
    let selected = '';
    const query: Record<string, unknown> = {};
    const run = () => source(table).filter((row) => filters.every(([col, val]) => row[col] === val));
    for (const op of ['order', 'limit', 'in', 'neq']) {
      query[op] = (...args: unknown[]) => {
        calls.push({ table, op, args });
        return query;
      };
    }
    query.select = (columns: string) => {
      selected = columns;
      calls.push({ table, op: 'select', args: [columns] });
      return query;
    };
    query.eq = (column: string, value: unknown) => {
      filters.push([column, value]);
      calls.push({ table, op: 'eq', args: [column, value] });
      return query;
    };
    query.maybeSingle = async () => {
      const rows = run();
      const row = rows[0] ? { ...rows[0] } : null;
      // Token columns are only returned when selected, like PostgREST.
      if (row && !selected.includes('checkin_token_encrypted')) delete row.checkin_token_encrypted;
      return { data: row, error: null };
    };
    query.then = (resolve: (value: { data: unknown; error: unknown }) => unknown) =>
      resolve({
        data: run().map((row) => {
          const copy = { ...row };
          if (!selected.includes('checkin_token_encrypted')) delete copy.checkin_token_encrypted;
          return copy;
        }),
        error: null,
      });
    return query;
  });

  const rpc = vi.fn(async (name: string, args: Record<string, unknown> = {}) => {
    calls.push({ table: `rpc:${name}`, op: 'rpc', args: [args] });
    const handler = options.rpc?.[name];
    return handler ? handler(args) : { data: null, error: { message: 'no rpc in test', code: 'XX000' } };
  });

  const db = { from, rpc, auth: { getUser: async () => ({ data: { user: null }, error: null }) } };
  return { db: db as unknown as Db, from, rpc, calls, state };
}

/** P0001 error as PostgREST reports an RPC `raise exception '<CODE>'`. */
export function rpcError(code: string) {
  return { data: null, error: { code: 'P0001', message: code, details: null, hint: null } };
}
