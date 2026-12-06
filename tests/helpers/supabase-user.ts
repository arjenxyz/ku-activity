import { vi } from 'vitest';
import { createClient } from '@/utils/supabase/server';

export type FakeAuthUser = {
  id: string;
  email: string | null;
  email_confirmed_at: string | null;
};

export type FakeProfile = {
  id: string;
  full_name: string | null;
  email: string | null;
  role: string;
  is_active: boolean;
};

/** A minimal Supabase client: `auth.getUser()` returns `user`, `profiles` returns `profile`. */
export function fakeSupabaseClient(user: FakeAuthUser | null, profile: FakeProfile | null) {
  const query: Record<string, unknown> = {};
  const chain = () => query;
  for (const name of ['select', 'eq', 'neq', 'in', 'order', 'limit']) query[name] = chain;
  query.maybeSingle = async () => ({ data: profile, error: null });
  return {
    auth: { getUser: async () => ({ data: { user }, error: null }) },
    from: () => query,
    rpc: async () => ({ data: null, error: { message: 'rpc disabled in tests' } }),
  };
}

/**
 * Make the real getSiteSession() see a signed-in Supabase user (server client stub from
 * tests/helpers/setup.ts). Lasts until the end of the test file unless reset.
 */
export function signInSupabaseUser(user: FakeAuthUser | null, profile: FakeProfile | null) {
  vi.mocked(createClient).mockImplementation(
    (async () => fakeSupabaseClient(user, profile)) as unknown as typeof createClient
  );
}

export const DEV_ID = '11111111-1111-4111-8111-111111111111';
export const DEV_EMAIL = 'dev.person@example.test';

export function devUser(overrides: Partial<FakeAuthUser> = {}): FakeAuthUser {
  return { id: DEV_ID, email: DEV_EMAIL, email_confirmed_at: '2026-12-01T10:00:00Z', ...overrides };
}

export function profileFor(role: string, overrides: Partial<FakeProfile> = {}): FakeProfile {
  return { id: DEV_ID, full_name: 'Geliştirici Kişi', email: DEV_EMAIL, role, is_active: true, ...overrides };
}
