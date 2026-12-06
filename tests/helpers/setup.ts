/**
 * Global test setup (vitest `setupFiles`).
 *
 * - `@/lib/auth/get-site-session`: getSiteSession() returns the session set
 *   with mockSession(); without one it runs the real code.
 * - `next/headers`: cookies()/headers() read the jar from setRequestCookies().
 * - `@/utils/supabase/server`: a stub client with no signed-in user, so the
 *   real auth path never reaches a network.
 * - `@/utils/supabase/admin`: throws. Tests must never reach a real database.
 */
import { afterEach, beforeEach, vi } from 'vitest';
import { clearRequestCookies, cookieJar } from './cookies';
import { clearSessionMock, currentSessionOverride } from './session';
import { resetMemoryStores } from './stores';

// No real Supabase project in tests, ever.
delete process.env.NEXT_PUBLIC_SUPABASE_URL;
delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
delete process.env.SUPABASE_SERVICE_ROLE_KEY;
process.env.CHECKIN_TOKEN_SECRET = 'test-only-checkin-secret';

vi.mock('@/lib/auth/get-site-session', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/get-site-session')>();
  return {
    ...actual,
    getSiteSession: vi.fn(async () => {
      const override = currentSessionOverride();
      return override === undefined ? actual.getSiteSession() : override;
    }),
  };
});

// `server-only` throws outside a React Server Component bundle; route handlers import it.
vi.mock('server-only', () => ({}));

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => cookieJar()),
  headers: vi.fn(async () => new Headers()),
}));

vi.mock('@/utils/supabase/server', () => {
  const emptyQuery = () => {
    const query: Record<string, unknown> = {};
    const chain = () => query;
    for (const name of ['select', 'eq', 'neq', 'in', 'order', 'limit', 'insert', 'update', 'upsert', 'delete']) {
      query[name] = chain;
    }
    query.maybeSingle = async () => ({ data: null, error: null });
    query.single = async () => ({ data: null, error: { message: 'not found in tests' } });
    query.then = (resolve: (value: unknown) => unknown) => resolve({ data: [], error: null });
    return query;
  };
  return {
    createClient: vi.fn(async () => ({
      auth: { getUser: async () => ({ data: { user: null }, error: null }) },
      from: () => emptyQuery(),
      rpc: async () => ({ data: null, error: { message: 'rpc disabled in tests' } }),
    })),
  };
});

vi.mock('@/utils/supabase/admin', () => ({
  createAdminClient: vi.fn(() => {
    throw new Error('createAdminClient() is disabled in unit tests');
  }),
}));

beforeEach(() => {
  resetMemoryStores();
  clearSessionMock();
  clearRequestCookies();
});

afterEach(() => {
  vi.unstubAllEnvs();
});
