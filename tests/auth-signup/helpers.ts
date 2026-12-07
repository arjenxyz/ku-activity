import { vi } from 'vitest';
import { createClient } from '@/utils/supabase/server';
import { createAdminClient } from '@/utils/supabase/admin';

export type SignUpCall = { email: string; password: string; options?: { data?: Record<string, unknown>; emailRedirectTo?: string } };

/** Server client stub that records auth calls. */
export function stubAuthClient(opts: {
  signUpError?: { message: string; code?: string; status?: number } | null;
  signInError?: { message: string; code?: string } | null;
  profile?: { role: string; full_name: string | null; is_active: boolean } | null;
} = {}) {
  const calls = { signUp: [] as SignUpCall[], signIn: [] as { email: string; password: string }[], signOut: 0 };
  const query: Record<string, unknown> = {};
  const chain = () => query;
  for (const name of ['select', 'eq', 'limit']) query[name] = chain;
  query.maybeSingle = async () => ({ data: opts.profile ?? null, error: null });
  const client = {
    auth: {
      getUser: async () => ({ data: { user: null }, error: null }),
      signUp: async (args: SignUpCall) => {
        calls.signUp.push(args);
        return { data: { user: null, session: null }, error: opts.signUpError ?? null };
      },
      signInWithPassword: async (args: { email: string; password: string }) => {
        calls.signIn.push(args);
        if (opts.signInError) return { data: { user: null, session: null }, error: opts.signInError };
        return { data: { user: { id: '22222222-2222-4222-8222-222222222222' }, session: {} }, error: null };
      },
      signOut: async () => {
        calls.signOut += 1;
        return { error: null };
      },
    },
    from: () => query,
  };
  vi.mocked(createClient).mockImplementation((async () => client) as unknown as typeof createClient);
  return calls;
}

/** Service-role stub for the student-number pre-check. */
export function stubAdminProfiles(existingStudentNos: string[]) {
  vi.mocked(createAdminClient).mockImplementation((() => ({
    from: () => {
      let value = '';
      const q = {
        select: () => q,
        eq: (_col: string, v: string) => {
          value = v;
          return q;
        },
        limit: async () => ({ data: existingStudentNos.includes(value) ? [{ id: 'x' }] : [], error: null }),
      };
      return q;
    },
  })) as unknown as typeof createAdminClient);
}

export const VALID = {
  firstName: 'ayşe',
  lastName: 'yılmaz',
  email: 'Ayse@Example.test',
  password: 'guvenli1234',
  studentNo: ' 2021 00184 ',
  department: 'Turizm İşletmeciliği',
  classYear: '2',
  phone: '+905349685687',
  kvkkConsent: true,
  termsAccepted: true,
  locale: 'tr',
};
