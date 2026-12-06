/**
 * Developer access (DEVELOPER_EMAILS): a confirmed Supabase user listed in the env var may view
 * the admin, staff and student panels. The decision is server-side, goes through getSiteSession()
 * / requireRole() and the middleware, and never through the demo cookie.
 */
import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { jsonRequest, setRequestCookies } from '../helpers';
import { DEV_EMAIL, devUser, profileFor, signInSupabaseUser } from '../helpers/supabase-user';
import { DEV_ROLE_COOKIE, developerViewRole, isDeveloperUser, parseDeveloperEmails } from '@/lib/auth/developer';
import { DEMO_COOKIE, signDemoCookie } from '@/lib/auth/demo-cookie';
import { getSiteSession } from '@/lib/auth/get-site-session';
import { GET as adminEventsGET } from '@/app/api/admin/events/route';
import { POST as devViewPOST } from '@/app/api/dev/view/route';

vi.mock('@/utils/supabase/middleware', async () => {
  const { NextResponse } = await import('next/server');
  const { createClient } = await import('@/utils/supabase/server');
  return {
    updateSession: vi.fn(async () => NextResponse.next()),
    // Same stub the server client uses, so signInSupabaseUser() drives both.
    getSupabaseMiddlewareClient: vi.fn(async () => createClient()),
  };
});

afterEach(() => signInSupabaseUser(null, null));

describe('isDeveloperUser', () => {
  const env = (value: string) => ({ DEVELOPER_EMAILS: value }) as unknown as NodeJS.ProcessEnv;
  const confirmed = { email: DEV_EMAIL, email_confirmed_at: '2026-12-01T10:00:00Z' };

  it('matches a confirmed listed e-mail, case and spaces ignored', () => {
    expect(isDeveloperUser(confirmed, env(` other@example.test , ${DEV_EMAIL.toUpperCase()} `))).toBe(true);
    expect(isDeveloperUser({ ...confirmed, email: DEV_EMAIL.toUpperCase() }, env(DEV_EMAIL))).toBe(true);
  });

  it('is off when the env var is empty or unset', () => {
    expect(isDeveloperUser(confirmed, env(''))).toBe(false);
    expect(isDeveloperUser(confirmed, {} as unknown as NodeJS.ProcessEnv)).toBe(false);
    expect(isDeveloperUser(confirmed, env(' , ,'))).toBe(false);
  });

  it('refuses other e-mails, unconfirmed e-mails and missing users', () => {
    expect(isDeveloperUser({ ...confirmed, email: 'someone@example.test' }, env(DEV_EMAIL))).toBe(false);
    expect(isDeveloperUser({ ...confirmed, email_confirmed_at: null }, env(DEV_EMAIL))).toBe(false);
    expect(isDeveloperUser({ ...confirmed, email: null }, env(DEV_EMAIL))).toBe(false);
    expect(isDeveloperUser(null, env(DEV_EMAIL))).toBe(false);
  });

  it('does not accept domain wildcards or partial matches', () => {
    expect(parseDeveloperEmails(env('@example.test'))).toEqual([]);
    expect(isDeveloperUser(confirmed, env('@example.test'))).toBe(false);
    expect(isDeveloperUser({ ...confirmed, email: `x${DEV_EMAIL}` }, env(DEV_EMAIL))).toBe(false);
  });

  it('view role defaults to admin and ignores junk', () => {
    expect(developerViewRole(undefined)).toBe('admin');
    expect(developerViewRole('superuser')).toBe('admin');
    expect(developerViewRole('student')).toBe('student');
  });
});

describe('getSiteSession / requireRole for a developer', () => {
  it('a listed, confirmed student account gets admin and passes admin API routes', async () => {
    vi.stubEnv('DEVELOPER_EMAILS', DEV_EMAIL);
    signInSupabaseUser(devUser(), profileFor('student'));
    const session = await getSiteSession();
    expect(session).toMatchObject({ role: 'admin', developer: true, profileRole: 'student', demo: false });
    expect((await adminEventsGET()).status).toBe(200);
  });

  it('the view cookie picks staff or student for a developer', async () => {
    vi.stubEnv('DEVELOPER_EMAILS', DEV_EMAIL);
    signInSupabaseUser(devUser(), profileFor('admin'));
    setRequestCookies({ [DEV_ROLE_COOKIE]: 'student' });
    expect((await getSiteSession())?.role).toBe('student');
    expect((await adminEventsGET()).status).toBe(403);
    setRequestCookies({ [DEV_ROLE_COOKIE]: 'staff' });
    expect((await getSiteSession())?.role).toBe('staff');
  });

  it('another e-mail keeps its profile role, even with a forged view cookie', async () => {
    vi.stubEnv('DEVELOPER_EMAILS', DEV_EMAIL);
    signInSupabaseUser(devUser({ email: 'student@example.test' }), profileFor('student', { email: DEV_EMAIL }));
    setRequestCookies({ [DEV_ROLE_COOKIE]: 'admin' });
    const session = await getSiteSession();
    expect(session?.role).toBe('student');
    expect(session?.developer).toBeUndefined();
    expect((await adminEventsGET()).status).toBe(403);
  });

  it('an unconfirmed e-mail gets nothing extra', async () => {
    vi.stubEnv('DEVELOPER_EMAILS', DEV_EMAIL);
    signInSupabaseUser(devUser({ email_confirmed_at: null }), profileFor('student'));
    setRequestCookies({ [DEV_ROLE_COOKIE]: 'admin' });
    expect((await getSiteSession())?.role).toBe('student');
    expect((await adminEventsGET()).status).toBe(403);
  });

  it('is off when DEVELOPER_EMAILS is empty', async () => {
    vi.stubEnv('DEVELOPER_EMAILS', '');
    signInSupabaseUser(devUser(), profileFor('student'));
    setRequestCookies({ [DEV_ROLE_COOKIE]: 'admin' });
    expect((await getSiteSession())?.developer).toBeUndefined();
    expect((await adminEventsGET()).status).toBe(403);
  });

  it('an inactive profile is still refused', async () => {
    vi.stubEnv('DEVELOPER_EMAILS', DEV_EMAIL);
    signInSupabaseUser(devUser(), profileFor('student', { is_active: false }));
    expect(await getSiteSession()).toBeNull();
    expect((await adminEventsGET()).status).toBe(401);
  });

  it('never works through the demo cookie', async () => {
    vi.stubEnv('DEMO_MODE', 'true');
    vi.stubEnv('DEMO_SESSION_SECRET', 'unit-test-demo-secret');
    // Even with every demo account e-mail listed, a demo session is never a developer.
    vi.stubEnv('DEVELOPER_EMAILS', 'admin@demo.local,staff@demo.local,ogrenci@demo.local');
    setRequestCookies({ [DEMO_COOKIE]: (await signDemoCookie('student'))!, [DEV_ROLE_COOKIE]: 'admin' });
    const session = await getSiteSession();
    expect(session).toMatchObject({ role: 'student', demo: true });
    expect(session?.developer).toBeUndefined();
    expect((await adminEventsGET()).status).toBe(403);

    // A forged (unsigned) demo cookie plus the view cookie gives no session at all.
    setRequestCookies({ [DEMO_COOKIE]: 'admin', [DEV_ROLE_COOKIE]: 'admin' });
    expect(await getSiteSession()).toBeNull();
    expect((await adminEventsGET()).status).toBe(401);
  });
});

describe('POST /api/dev/view', () => {
  it('sets the view cookie for a developer', async () => {
    vi.stubEnv('DEVELOPER_EMAILS', DEV_EMAIL);
    signInSupabaseUser(devUser(), profileFor('student'));
    const res = await devViewPOST(jsonRequest('/api/dev/view', 'POST', { role: 'staff' }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ role: 'staff', home: '/staff' });
    const cookie = res.headers.get('set-cookie') ?? '';
    expect(cookie).toContain(`${DEV_ROLE_COOKIE}=staff`);
    expect(cookie.toLowerCase()).toContain('httponly');
  });

  it('rejects an invalid role', async () => {
    vi.stubEnv('DEVELOPER_EMAILS', DEV_EMAIL);
    signInSupabaseUser(devUser(), profileFor('student'));
    expect((await devViewPOST(jsonRequest('/api/dev/view', 'POST', { role: 'root' }))).status).toBe(400);
  });

  it('is 404 for non-developers', async () => {
    vi.stubEnv('DEVELOPER_EMAILS', DEV_EMAIL);
    signInSupabaseUser(devUser({ email: 'other@example.test' }), profileFor('admin'));
    const res = await devViewPOST(jsonRequest('/api/dev/view', 'POST', { role: 'admin' }));
    expect(res.status).toBe(404);
    expect(res.headers.get('set-cookie')).toBeNull();
  });
});

describe('middleware', () => {
  async function run(path: string, cookies: Record<string, string> = {}) {
    const { middleware } = await import('@/middleware');
    const req = new NextRequest(`http://localhost:3000${path}`);
    for (const [k, v] of Object.entries(cookies)) req.cookies.set(k, v);
    const res = await middleware(req);
    return res.headers.get('location');
  }

  it('lets a developer into /admin, /staff and student pages', async () => {
    vi.stubEnv('DEVELOPER_EMAILS', DEV_EMAIL);
    signInSupabaseUser(devUser(), profileFor('student'));
    expect(await run('/admin/events')).toBeNull();
    expect(await run('/staff')).toBeNull();
    expect(await run('/kayitlarim', { [DEV_ROLE_COOKIE]: 'student' })).toBeNull();
    expect(await run('/staff', { [DEV_ROLE_COOKIE]: 'staff' })).toBeNull();
  });

  it('redirects a non-developer student away from /admin, view cookie or not', async () => {
    vi.stubEnv('DEVELOPER_EMAILS', DEV_EMAIL);
    signInSupabaseUser(devUser({ email: 'other@example.test' }), profileFor('student'));
    expect(await run('/admin/events', { [DEV_ROLE_COOKIE]: 'admin' })).toBe('http://localhost:3000/');
    signInSupabaseUser(devUser({ email_confirmed_at: null }), profileFor('student'));
    expect(await run('/admin/events', { [DEV_ROLE_COOKIE]: 'admin' })).toBe('http://localhost:3000/');
    vi.stubEnv('DEVELOPER_EMAILS', '');
    signInSupabaseUser(devUser(), profileFor('student'));
    expect(await run('/admin/events', { [DEV_ROLE_COOKIE]: 'admin' })).toBe('http://localhost:3000/');
  });
});
