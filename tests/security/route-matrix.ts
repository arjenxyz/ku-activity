/**
 * Authorization matrix: one row per (route, method, role) with the expected
 * HTTP status. `route-matrix.test.ts` runs every row.
 *
 * Every task that adds or changes an API route adds or updates its rows here
 * in the same PR. TEST-02 completes the matrix against real Supabase.
 *
 * Roles (see tests/helpers/session.ts):
 *   anon, student (owns demo-reg-abana-ayse), otherStudent, staff,
 *   unassignedStaff, admin.
 *
 * `requires` marks rows that describe behaviour from a task not yet merged;
 * they are skipped until that task lands (see tests/helpers/features.ts).
 */
import type { TestRole } from '../helpers/session';

export type MatrixRole = TestRole;
export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

export type MatrixRow = {
  /** Route as in src/app/api, e.g. `/api/registrations/[id]`. Must be a key of ROUTE_MODULES. */
  route: string;
  method: HttpMethod;
  role: MatrixRole;
  expected: number;
  /** Values for dynamic segments, e.g. `{ id: 'demo-reg-abana-ayse' }`. */
  params?: Record<string, string>;
  /** Query string without `?`. */
  query?: string;
  /** JSON body (or form fields when `form` is true). */
  body?: Record<string, unknown>;
  form?: boolean;
  /** Extra request headers. */
  headers?: Record<string, string>;
  /** Environment for this row (restored afterwards). */
  env?: Record<string, string>;
  /** Task id whose merge this row depends on. */
  requires?: 'PAY-01';
  note?: string;
};

/** Route → handler module. Add new routes here. */
export const ROUTE_MODULES: Record<string, () => Promise<Record<string, unknown>>> = {
  '/api/admin/email-preview': () => import('@/app/api/admin/email-preview/route'),
  '/api/admin/email-test': () => import('@/app/api/admin/email-test/route'),
  '/api/dev/view': () => import('@/app/api/dev/view/route'),
  '/api/admin/events': () => import('@/app/api/admin/events/route'),
  '/api/admin/events/delete-challenge': () => import('@/app/api/admin/events/delete-challenge/route'),
  '/api/admin/sponsors': () => import('@/app/api/admin/sponsors/route'),
  '/api/admin/team': () => import('@/app/api/admin/team/route'),
  '/api/admin/team/members': () => import('@/app/api/admin/team/members/route'),
  '/api/check-in': () => import('@/app/api/check-in/route'),
  '/api/check-in/events': () => import('@/app/api/check-in/events/route'),
  '/api/cron/notifications': () => import('@/app/api/cron/notifications/route'),
  '/api/cron/maintenance': () => import('@/app/api/cron/maintenance/route'),
  '/api/cron/supabase-keepalive': () => import('@/app/api/cron/supabase-keepalive/route'),
  '/api/auth/signup': () => import('@/app/api/auth/signup/route'),
  '/api/demo/login': () => import('@/app/api/demo/login/route'),
  '/api/demo/logout': () => import('@/app/api/demo/logout/route'),
  '/api/events': () => import('@/app/api/events/route'),
  '/api/health': () => import('@/app/api/health/route'),
  '/api/events/[id]': () => import('@/app/api/events/[id]/route'),
  '/api/events/[id]/waitlist': () => import('@/app/api/events/[id]/waitlist/route'),
  '/api/notifications/preferences': () => import('@/app/api/notifications/preferences/route'),
  '/api/notifications/unsubscribe': () => import('@/app/api/notifications/unsubscribe/route'),
  '/api/payments/cash': () => import('@/app/api/payments/cash/route'),
  '/api/payments/claims': () => import('@/app/api/payments/claims/route'),
  '/api/payments/claims/[id]/receipt': () => import('@/app/api/payments/claims/[id]/receipt/route'),
  '/api/payments/custody': () => import('@/app/api/payments/custody/route'),
  '/api/payments/participants': () => import('@/app/api/payments/participants/route'),
  '/api/profile': () => import('@/app/api/profile/route'),
  '/api/registrations': () => import('@/app/api/registrations/route'),
  '/api/registrations/[id]': () => import('@/app/api/registrations/[id]/route'),
  '/api/registrations/[id]/token': () => import('@/app/api/registrations/[id]/token/route'),
  '/api/session': () => import('@/app/api/session/route'),
  '/api/sponsors': () => import('@/app/api/sponsors/route'),
  '/api/team/members': () => import('@/app/api/team/members/route'),
  '/api/webhooks/resend': () => import('@/app/api/webhooks/resend/route'),
  '/api/auth/arjenhub/start': () => import('@/app/api/auth/arjenhub/start/route'),
  '/api/auth/arjenhub/callback': () => import('@/app/api/auth/arjenhub/callback/route'),
};

type Expectations = Partial<Record<MatrixRole, number>>;
type Extra = Omit<MatrixRow, 'route' | 'method' | 'role' | 'expected'>;

/** Expand one route+method into a row per role. */
function rows(route: string, method: HttpMethod, expect: Expectations, extra: Extra = {}): MatrixRow[] {
  return (Object.entries(expect) as Array<[MatrixRole, number]>).map(([role, expected]) => ({
    route,
    method,
    role,
    expected,
    ...extra,
  }));
}

const NON_ADMIN = { anon: 401, student: 403, otherStudent: 403, staff: 403, unassignedStaff: 403 } as const;
const OWN_REG = { id: 'demo-reg-abana-ayse' };
/** A well-formed registration id the stubbed database does not know. */
const REG_UUID = '11111111-2222-4333-8444-555555555555';
const OWN_PARTICIPANT = 'eventId=abana-2027&registrationNo=ABN-2027-000184';

export const ROUTE_MATRIX: MatrixRow[] = [
  // --- Public -------------------------------------------------------------
  ...rows('/api/events', 'GET', { anon: 200, student: 200, admin: 200 }),
  ...rows('/api/events/[id]', 'GET', { anon: 404 }, { params: { id: 'abana-2027' }, note: 'EVT-01: read from Supabase; the test stub has no rows' }),
  ...rows('/api/session', 'GET', { anon: 200, student: 200 }),
  ...rows('/api/sponsors', 'GET', { anon: 200 }),
  ...rows('/api/team/members', 'GET', { anon: 200 }),
  ...rows('/api/demo/login', 'POST', { anon: 404, admin: 404 }, { body: { role: 'admin' }, env: { DEMO_MODE: 'false' } }),
  // Demo on, accounts not configured: generic 500 (never a session, never which variable is missing).
  ...rows('/api/demo/login', 'POST', { anon: 500 }, { body: { role: 'admin' }, env: { DEMO_MODE: 'true' } }),
  ...rows('/api/demo/logout', 'POST', { anon: 200, student: 200 }),
  // Signup is public; an empty body fails validation before Supabase is called.
  ...rows('/api/auth/signup', 'POST', { anon: 400, student: 400 }, { body: {} }),
  // Cron needs the header secret; a session never helps.
  ...rows('/api/cron/supabase-keepalive', 'GET', { anon: 401, admin: 401 }, { env: { CRON_SECRET: 'test-cron-secret' } }),
  ...rows('/api/cron/notifications', 'GET', { anon: 401, admin: 401 }, { env: { CRON_SECRET: 'test-cron-secret' } }),
  ...rows('/api/cron/maintenance', 'GET', { anon: 401, admin: 401 }, { env: { CRON_SECRET: 'test-cron-secret' } }),

  // --- E-mail notifications ---------------------------------------------------
  // Preferences need the signed e-mail token or a real (non-demo) session. The
  // non-demo student passes auth and then hits the test's "no database" stub.
  ...rows('/api/notifications/preferences', 'GET', { anon: 401, student: 401, admin: 401, otherStudent: 503 }),
  ...rows('/api/notifications/preferences', 'POST', { anon: 401, student: 401 }, { body: { reminders_enabled: false } }),
  ...rows('/api/notifications/preferences', 'GET', { anon: 401 }, {
    query: 't=00000000-0000-4000-8000-000000000002.forged',
    env: { EMAIL_LINK_SECRET: 'test-email-link-secret-0123456789abcdef' },
  }),
  ...rows('/api/notifications/unsubscribe', 'POST', { anon: 400, admin: 400 }, { query: 't=bad&c=reminders' }),
  ...rows('/api/webhooks/resend', 'POST', { anon: 503 }, { body: {}, note: 'not configured without RESEND_WEBHOOK_SECRET' }),
  ...rows('/api/webhooks/resend', 'POST', { anon: 400, admin: 400 }, {
    body: { type: 'email.complained', data: { to: ['x@example.test'] } },
    env: { RESEND_WEBHOOK_SECRET: 'whsec_dGVzdC13ZWJob29rLXNlY3JldA==' },
    note: 'unsigned payload is refused',
  }),
  ...rows('/api/admin/email-preview', 'GET', { ...NON_ADMIN, admin: 200 }),
  ...rows('/api/admin/email-preview', 'GET', { admin: 200, student: 403 }, { query: 'kind=payment_due' }),
  ...rows('/api/admin/email-preview', 'GET', { admin: 200, student: 403 }, { query: 'auth=reset_password&lang=en' }),
  // Test sends go only to the caller's own confirmed Supabase e-mail; demo sessions have none.
  ...rows('/api/admin/email-test', 'GET', { ...NON_ADMIN, admin: 200 }),
  ...rows('/api/admin/email-test', 'POST', { ...NON_ADMIN, admin: 403 }, {
    body: { group: 'notification', kind: 'payment_due', locale: 'tr' },
    note: 'admin is a demo session: NO_VERIFIED_EMAIL',
  }),
  // Developer view switch: 404 for everyone who is not a DEVELOPER_EMAILS Supabase user.
  ...rows('/api/dev/view', 'POST', { anon: 404, student: 404, otherStudent: 404, staff: 404, admin: 404 }, {
    body: { role: 'admin' },
    env: { DEVELOPER_EMAILS: 'admin@demo.local,mehmet@example.test' },
  }),

  // --- Admin only -----------------------------------------------------------
  ...rows('/api/admin/events', 'GET', { ...NON_ADMIN, admin: 200 }),
  ...rows('/api/admin/events', 'POST', { ...NON_ADMIN, admin: 400 }, { body: {}, note: 'admin: empty body fails validation' }),
  ...rows('/api/admin/events', 'PATCH', { ...NON_ADMIN, admin: 400 }, { body: {} }),
  ...rows('/api/admin/events', 'DELETE', { ...NON_ADMIN, admin: 400 }, { body: { id: 'abana-2027' } }),
  ...rows('/api/admin/events/delete-challenge', 'POST', { ...NON_ADMIN, admin: 404 }, { body: { id: 'no-such-event' } }),
  ...rows('/api/admin/sponsors', 'GET', { ...NON_ADMIN, admin: 200 }),
  ...rows('/api/admin/sponsors', 'POST', NON_ADMIN, { body: {} }),
  ...rows('/api/admin/sponsors', 'PATCH', NON_ADMIN, { body: {} }),
  ...rows('/api/admin/sponsors', 'DELETE', NON_ADMIN, { body: {} }),
  ...rows('/api/admin/team', 'GET', NON_ADMIN),
  ...rows('/api/admin/team', 'POST', NON_ADMIN, { body: {} }),
  ...rows('/api/admin/team', 'PATCH', NON_ADMIN, { body: {} }),
  ...rows('/api/admin/team/members', 'GET', { ...NON_ADMIN, admin: 200 }),
  ...rows('/api/admin/team/members', 'POST', NON_ADMIN, { body: {} }),
  ...rows('/api/admin/team/members', 'PATCH', NON_ADMIN, { body: {} }),
  ...rows('/api/admin/team/members', 'DELETE', NON_ADMIN, { body: {} }),

  // --- Staff check-in -------------------------------------------------------
  ...rows('/api/check-in', 'POST', { anon: 401, student: 403, otherStudent: 403, staff: 400, admin: 400 }, {
    body: { token: 'not-a-token', eventId: 'abana-2027' },
  }),
  // tanisma-2026 has assignedToStaff=false. Per-user assignment arrives with ADM-01/STF-01;
  // until then every staff account counts as unassigned for it.
  ...rows('/api/check-in', 'POST', { unassignedStaff: 403, staff: 403 }, {
    body: { token: 'EMS-7F3A9C', eventId: 'tanisma-2026' },
  }),

  ...rows('/api/check-in/events', 'GET', { anon: 401, student: 403, otherStudent: 403, staff: 200, unassignedStaff: 200, admin: 200 }),

  // --- Profile --------------------------------------------------------------
  // Auth passes for every role; the stub database has no profile row, so 404 (SEC-02 removed the demo profile store).
  ...rows('/api/profile', 'GET', { anon: 401, student: 404, staff: 404, admin: 404, otherStudent: 404 }),
  ...rows('/api/profile', 'PATCH', { anon: 401, staff: 403, admin: 403, unassignedStaff: 403 }, { body: {} }),

  // --- Registrations --------------------------------------------------------
  ...rows('/api/registrations', 'GET', { anon: 401, staff: 403, unassignedStaff: 403, student: 200, otherStudent: 200, admin: 200 }),
  ...rows('/api/registrations', 'POST', { anon: 401, staff: 403, admin: 403, student: 400 }, { body: {} }),
  // REG-01: registrations live in Supabase (stubbed here: no rows). The legacy cookie demo sessions
  // (student, admin) have no Supabase user, so they see nothing and cannot write. Ownership with real
  // rows is covered in tests/registrations/.
  ...rows('/api/registrations/[id]', 'GET', { anon: 401, staff: 403, student: 404, otherStudent: 404, admin: 404 }, { params: OWN_REG }),
  ...rows('/api/registrations/[id]', 'GET', { otherStudent: 404 }, { params: { id: REG_UUID } }),
  ...rows('/api/registrations/[id]', 'DELETE', { anon: 401, staff: 403, admin: 403, student: 403, otherStudent: 404 }, {
    params: OWN_REG,
    note: 'student: legacy demo session cannot write (demoForbidden)',
  }),
  ...rows('/api/registrations/[id]', 'DELETE', { otherStudent: 404 }, { params: { id: REG_UUID } }),
  ...rows('/api/registrations/[id]/token', 'GET', { anon: 401, staff: 403, otherStudent: 404, student: 404, admin: 404 }, {
    params: OWN_REG,
  }),
  ...rows('/api/registrations/[id]/token', 'GET', { otherStudent: 404 }, { params: { id: REG_UUID } }),

  // --- Waitlist (WAIT-01) ---------------------------------------------------
  // Students only. The legacy demo student has no Supabase user: GET answers { entry: null },
  // writes are refused. A real student gets 404 for an unknown event (stub has no rows).
  ...rows('/api/events/[id]/waitlist', 'GET', { anon: 401, staff: 403, unassignedStaff: 403, admin: 403, student: 200, otherStudent: 404 }, {
    params: { id: 'no-such-event' },
  }),
  ...rows('/api/events/[id]/waitlist', 'POST', { anon: 401, staff: 403, unassignedStaff: 403, admin: 403, student: 403, otherStudent: 404 }, {
    params: { id: 'no-such-event' },
    body: {},
    note: 'student: legacy demo session cannot write (demoForbidden)',
  }),
  ...rows('/api/events/[id]/waitlist', 'DELETE', { anon: 401, staff: 403, unassignedStaff: 403, admin: 403, student: 403, otherStudent: 404 }, {
    params: { id: 'no-such-event' },
  }),

  // --- Payments (PAY-01 rules) ----------------------------------------------
  ...rows('/api/payments/claims', 'GET', { anon: 401, student: 200, staff: 403, admin: 200 }, { requires: 'PAY-01' }),
  ...rows('/api/payments/claims', 'PATCH', { anon: 401, student: 403, staff: 403 }, {
    body: { claimId: 'claim_demo_mehmet', approve: true, disclaimerAck: true },
    requires: 'PAY-01',
  }),
  // RCPT-01: signed receipt links. Staff never see receipts; RLS hides other people's claims (404).
  ...rows('/api/payments/claims/[id]/receipt', 'GET', { anon: 401, staff: 403, student: 404, otherStudent: 404, admin: 404 }, {
    params: { id: '0b8f4c1e-2d6a-4f3b-9c1e-2d6a4f3b9c1e' },
    note: 'no claim row is visible in the stubbed database',
  }),
  ...rows('/api/payments/claims/[id]/receipt', 'GET', { student: 400 }, { params: { id: 'not-a-uuid' } }),
  ...rows('/api/payments/cash', 'POST', { anon: 401, student: 403, otherStudent: 403 }, {
    body: { action: 'accept', token: 'unknown-token' },
    requires: 'PAY-01',
  }),
  ...rows('/api/payments/cash', 'POST', { anon: 401, otherStudent: 403 }, {
    body: { action: 'create', eventId: 'abana-2027', registrationNo: 'ABN-2027-000184' },
    requires: 'PAY-01',
  }),
  ...rows('/api/payments/cash', 'GET', { anon: 401 }, { query: 'token=unknown', requires: 'PAY-01' }),
  ...rows('/api/payments/custody', 'GET', { anon: 401, student: 403, staff: 200, admin: 200 }, {
    query: 'eventId=abana-2027',
    requires: 'PAY-01',
  }),
  ...rows('/api/payments/custody', 'POST', { anon: 401, student: 403 }, {
    body: { action: 'create', eventId: 'abana-2027', amount: 100, channel: 'cash' },
    requires: 'PAY-01',
  }),
  ...rows('/api/payments/participants', 'GET', { anon: 401, student: 403, staff: 200, admin: 200 }, {
    query: 'eventId=abana-2027',
    requires: 'PAY-01',
  }),
  ...rows('/api/payments/participants', 'GET', { anon: 401, student: 200, otherStudent: 403, staff: 200, admin: 200 }, {
    query: OWN_PARTICIPANT,
    requires: 'PAY-01',
  }),
  // --- MON-01 ---------------------------------------------------------------
  // Public uptime probe; Supabase is stubbed in tests, so the database is "down" (503) for everyone.
  // Same answer with or without a session: cron details need the CRON_SECRET header only.
  ...rows('/api/health', 'GET', { anon: 503, student: 503, admin: 503 }, { env: { CRON_SECRET: 'test-cron-secret' } }),
  // --- ArjenHub ile giriş -----------------------------------------------------
  // Kapalıyken (env boş) başlangıç /login'e yönlendirir, geri dönüş 404 verir.
  ...rows('/api/auth/arjenhub/start', 'GET', { anon: 307, student: 307 }),
  ...rows('/api/auth/arjenhub/callback', 'POST', { anon: 404, student: 404 }, { body: { code: 'x', state: 'y' } }),
  // Açıkken akış çerezi olmadan gelen kod state hatasıyla reddedilir; ağa hiç çıkılmaz.
  ...rows('/api/auth/arjenhub/start', 'GET', { anon: 307 }, {
    env: { NEXT_PUBLIC_ARJENHUB_SSO_URL: 'https://sso.example.com/functions/v1/sso', NEXT_PUBLIC_ARJENHUB_CLIENT_ID: 'ah_test' },
  }),
  ...rows('/api/auth/arjenhub/callback', 'POST', { anon: 400, student: 400 }, {
    body: { code: 'x', state: 'y' },
    env: { NEXT_PUBLIC_ARJENHUB_SSO_URL: 'https://sso.example.com/functions/v1/sso', NEXT_PUBLIC_ARJENHUB_CLIENT_ID: 'ah_test' },
  }),
];
