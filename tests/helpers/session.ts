import type { SiteSession } from '@/lib/auth/get-site-session';
import type { AppRole } from '@/lib/auth/roles';

/**
 * Session override shared with the `@/lib/auth/get-site-session` mock in
 * `tests/helpers/setup.ts`.
 *
 * - `undefined` (default): the real `getSiteSession()` runs, reading the
 *   cookies set with `setRequestCookies()` (Supabase is stubbed to "no user").
 * - `null`: no session (anonymous caller).
 * - a `SiteSession`: route handlers see that user.
 */
const state: { override: SiteSession | null | undefined } = { override: undefined };

export function currentSessionOverride() {
  return state.override;
}

/** Make route handlers see `session` (or no session when `null`). */
export function mockSession(session: SiteSession | null) {
  state.override = session;
}

/** Go back to the real getSiteSession() (cookie-driven). */
export function clearSessionMock() {
  state.override = undefined;
}

/** Ready-made sessions. Ids match the demo seed data where one exists. */
export const SESSIONS = {
  admin: { userId: 'demo-admin', role: 'admin', name: 'Demo Admin', email: 'admin@demo.local', demo: true },
  staff: { userId: 'demo-staff', role: 'staff', name: 'Demo Görevli', email: 'staff@demo.local', demo: true },
  /** Owns registration `demo-reg-abana-ayse` (ABN-2027-000184) in the seed data. */
  student: { userId: 'demo-student', role: 'student', name: 'Ayşe Yılmaz', email: 'ogrenci@demo.local', demo: true },
  /** A second student with no seeded data. */
  otherStudent: {
    userId: '00000000-0000-4000-8000-000000000002',
    role: 'student',
    name: 'Mehmet Demir',
    email: 'mehmet@example.test',
    demo: false,
  },
  /** Staff member who is not assigned to the test event (see route-matrix.ts). */
  unassignedStaff: {
    userId: '00000000-0000-4000-8000-000000000003',
    role: 'staff',
    name: 'Atanmamış Görevli',
    email: 'staff2@example.test',
    demo: false,
  },
} satisfies Record<string, SiteSession>;

export type TestRole = keyof typeof SESSIONS | 'anon';

export function sessionFor(role: TestRole): SiteSession | null {
  return role === 'anon' ? null : { ...SESSIONS[role] };
}

export function makeSession(role: AppRole, userId: string, name = 'Test Kullanıcı'): SiteSession {
  return { userId, role, name, email: null, demo: false };
}
