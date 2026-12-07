/**
 * Admin e-mail test panel: one rendered template, only to the caller's own confirmed
 * Supabase e-mail, [TEST] subject, rate limited, never through the notification outbox.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonRequest, mockSession, readJson, SESSIONS } from '../helpers';
import { DEV_EMAIL, DEV_ID, devUser, profileFor, signInSupabaseUser } from '../helpers/supabase-user';
import { NOTIFICATION_KINDS } from '@/lib/email/registry';
import { AUTH_KINDS, TEST_SEND_LIMITS } from '@/lib/email/test-send';

const sent: Array<Record<string, unknown>> = [];

vi.mock('@/lib/email/resend-sender', () => ({
  createResendSender: vi.fn(() => ({
    send: vi.fn(async (email: Record<string, unknown>) => {
      sent.push(email);
      return { id: `re_${sent.length}` };
    }),
  })),
}));

const { GET, POST } = await import('@/app/api/admin/email-test/route');
const { GET: previewGET } = await import('@/app/api/admin/email-preview/route');

const adminSession = { userId: DEV_ID, role: 'admin' as const, name: 'Geliştirici Kişi', email: 'profile-field@example.test', demo: false };
const body = (extra: Record<string, unknown> = {}) => ({ group: 'notification', kind: 'payment_due', locale: 'tr', ...extra });
const post = (b: Record<string, unknown>) => POST(jsonRequest('/api/admin/email-test', 'POST', b));

beforeEach(() => {
  sent.length = 0;
  vi.stubEnv('RESEND_API_KEY', 're_test_key');
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
});
afterEach(() => signInSupabaseUser(null, null));

describe('GET /api/admin/email-test', () => {
  it('lists all 14 notification and 4 auth templates with status', async () => {
    mockSession(adminSession);
    signInSupabaseUser(devUser(), profileFor('admin'));
    vi.stubEnv('EMAIL_FROM', '');
    const res = await GET();
    expect(res.status).toBe(200);
    const payload = (await readJson(res)) as { templates: unknown[]; status: Record<string, unknown> };
    expect(payload.templates).toHaveLength(NOTIFICATION_KINDS.length + AUTH_KINDS.length);
    expect(payload.templates).toHaveLength(18);
    expect(payload.status).toMatchObject({ configured: true, fromFallback: true, recipient: DEV_EMAIL, demo: false });
    expect(payload.status.from).toContain('onboarding@resend.dev');
  });

  it('is 403 for staff and students, 401 anonymous', async () => {
    mockSession(SESSIONS.staff);
    expect((await GET()).status).toBe(403);
    mockSession(SESSIONS.student);
    expect((await GET()).status).toBe(403);
    mockSession(null);
    expect((await GET()).status).toBe(401);
  });
});

describe('POST /api/admin/email-test', () => {
  it('sends to the confirmed auth e-mail only, ignoring any address in the body', async () => {
    mockSession(adminSession);
    signInSupabaseUser(devUser(), profileFor('admin'));
    const res = await post(body({ to: 'victim@example.test', email: 'victim@example.test' }));
    expect(res.status).toBe(200);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe(DEV_EMAIL);
    expect(String(sent[0].subject).startsWith('[TEST] ')).toBe(true);
    expect(sent[0].tags).toContainEqual({ name: 'category', value: 'test' });
    expect((sent[0].headers as Record<string, string>)['X-Bulusuruz-Test']).toBe('1');
  });

  it.each([...NOTIFICATION_KINDS.map((k) => ['notification', k]), ...AUTH_KINDS.map((k) => ['auth', k])])(
    '%s/%s renders in both languages',
    async (group, kind) => {
      mockSession(adminSession);
      signInSupabaseUser(devUser(), profileFor('admin'));
      for (const locale of ['tr', 'en']) {
        const res = await post({ group, kind, locale });
        expect(res.status).toBe(200);
      }
      expect(sent.every((e) => String(e.subject).startsWith('[TEST] ') && String(e.html).includes('<html'))).toBe(true);
    }
  );

  it('refuses a demo admin session (no Supabase identity)', async () => {
    mockSession(SESSIONS.admin);
    const res = await post(body());
    expect(res.status).toBe(403);
    expect(await readJson(res)).toEqual({ error: 'NO_VERIFIED_EMAIL' });
    expect(sent).toHaveLength(0);
  });

  it('refuses an unconfirmed e-mail and a session that does not match the auth user', async () => {
    mockSession(adminSession);
    signInSupabaseUser(devUser({ email_confirmed_at: null }), profileFor('admin'));
    expect((await post(body())).status).toBe(403);
    signInSupabaseUser(devUser({ id: '22222222-2222-4222-8222-222222222222' }), profileFor('admin', { id: '22222222-2222-4222-8222-222222222222' }));
    expect((await post(body())).status).toBe(403);
    expect(sent).toHaveLength(0);
  });

  it('is 503 without RESEND_API_KEY', async () => {
    vi.stubEnv('RESEND_API_KEY', '');
    mockSession(adminSession);
    signInSupabaseUser(devUser(), profileFor('admin'));
    expect((await post(body())).status).toBe(503);
  });

  it('validates template and locale', async () => {
    mockSession(adminSession);
    signInSupabaseUser(devUser(), profileFor('admin'));
    expect((await post(body({ kind: 'nope' }))).status).toBe(400);
    expect((await post(body({ group: 'auth', kind: 'payment_due' }))).status).toBe(400);
    expect((await post(body({ locale: 'de' }))).status).toBe(400);
    expect(sent).toHaveLength(0);
  });

  it('rate limits per user', async () => {
    mockSession(adminSession);
    signInSupabaseUser(devUser(), profileFor('admin'));
    const max = TEST_SEND_LIMITS[0].max;
    for (let i = 0; i < max; i += 1) expect((await post(body())).status).toBe(200);
    const res = await post(body());
    expect(res.status).toBe(429);
    expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(sent).toHaveLength(max);
  });

  it('is 403 for staff and students', async () => {
    mockSession(SESSIONS.staff);
    expect((await post(body())).status).toBe(403);
    mockSession(SESSIONS.otherStudent);
    expect((await post(body())).status).toBe(403);
    expect(sent).toHaveLength(0);
  });
});

describe('GET /api/admin/email-preview?auth=', () => {
  it('renders each auth template and 404s unknown ones', async () => {
    mockSession(SESSIONS.admin);
    for (const kind of AUTH_KINDS) {
      const res = await previewGET(new Request(`http://localhost:3000/api/admin/email-preview?auth=${kind}&lang=en`));
      expect(res.status).toBe(200);
      expect(await res.text()).toContain('<html');
    }
    const bad = await previewGET(new Request('http://localhost:3000/api/admin/email-preview?auth=evil'));
    expect(bad.status).toBe(404);
  });
});
