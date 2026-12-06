import { vi } from 'vitest';
import { createClient } from '@/utils/supabase/server';

type Result = { data: unknown; error: unknown };

/**
 * Minimal Supabase stand-in for check-in tests: `from(table)` resolves to `tables[table]`,
 * `rpc(name, args)` calls `rpcs[name]`. Every call is recorded.
 */
export function useFakeDb(opts: {
  tables?: Record<string, unknown[]>;
  rpcs?: Record<string, (args: Record<string, unknown>) => Result>;
}) {
  const calls = {
    from: [] as Array<{ table: string; filters: Array<[string, unknown]> }>,
    rpc: [] as Array<{ name: string; args: Record<string, unknown> }>,
  };
  const db = {
    auth: { getUser: async () => ({ data: { user: null }, error: null }) },
    from(table: string) {
      const entry = { table, filters: [] as Array<[string, unknown]> };
      calls.from.push(entry);
      const query: Record<string, unknown> = {};
      const chain = () => query;
      for (const name of ['select', 'neq', 'in', 'order', 'limit']) query[name] = chain;
      query.eq = (column: string, value: unknown) => {
        entry.filters.push([column, value]);
        return query;
      };
      const rows = opts.tables?.[table] ?? [];
      query.maybeSingle = async () => ({ data: rows[0] ?? null, error: null });
      query.then = (resolve: (value: Result) => unknown) => resolve({ data: rows, error: null });
      return query;
    },
    async rpc(name: string, args: Record<string, unknown>) {
      calls.rpc.push({ name, args });
      const handler = opts.rpcs?.[name];
      return handler ? handler(args) : { data: null, error: { message: `no fake for ${name}` } };
    },
  };
  vi.mocked(createClient).mockResolvedValue(db as never);
  return calls;
}

/** A PostgrestError as raised by `raise exception '<CODE>' using errcode = 'P0001'`. */
export function rpcError(code: string) {
  return { data: null, error: { code: 'P0001', message: code, details: null, hint: null } };
}
