/** SEC-02 rev 3: admin and developer access needs an AAL2 (TOTP) session; demo accounts are exempt. */
import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setRequestCookies } from '../helpers';
import { DEV_EMAIL, devUser, profileFor, signInSupabaseUser } from '../helpers/supabase-user';
import { DEV_ROLE_COOKIE } from '@/lib/auth/developer';
import { getSiteSession } from '@/lib/auth/get-site-session';
import { mfaStepFor } from '@/lib/auth/mfa';
import { GET as adminEventsGET } from '@/app/api/admin/events/route';

vi.mock('@/utils/supabase/middleware', async () => {
  const { NextResponse } = await import('next/server');
  const { createClient } = await import('@/utils/supabase/server');
  return {
    updateSession: vi.fn(async () => NextResponse.next()),
    getSupabaseMiddlewareClient: vi.fn(async () => createClient()),
  };
});

afterEach(() => signInSupabaseUser(null, null));

async function middlewareLocation(path: string) {
  const { middleware } = await import('@/middleware');
  const res = await middleware(new NextRequest(`http://localhost:3000${path}`));
  return res.headers.get('location');
}

describe('admin MFA', () => {
  it('an admin at AAL1 has no session and is sent to /login', async () => {
    signInSupabaseUser(devUser({ email: 'admin@example.test' }), profileFor('admin'), 'aal1');
    expect(await getSiteSession()).toBeNull();
    expect((await adminEventsGET()).status).toBe(401);
    expect(await middlewareLocation('/admin/events')).toBe('http://localhost:3000/login');
  });

  it('an admin at AAL2 gets in', async () => {
    signInSupabaseUser(devUser({ email: 'admin@example.test' }), profileFor('admin'), 'aal2');
    expect(await getSiteSession()).toMatchObject({ role: 'admin' });
    expect((await adminEventsGET()).status).toBe(200);
    expect(await middlewareLocation('/admin/events')).toBeNull();
  });

  it('students and staff are not forced', async () => {
    signInSupabaseUser(devUser({ email: 's@example.test' }), profileFor('student'), 'aal1');
    expect(await getSiteSession()).toMatchObject({ role: 'student' });
    signInSupabaseUser(devUser({ email: 'st@example.test' }), profileFor('staff'), 'aal1');
    expect(await getSiteSession()).toMatchObject({ role: 'staff' });
  });

  it('the demo admin account is exempt', async () => {
    vi.stubEnv('DEMO_MODE', 'true');
    vi.stubEnv('DEMO_ADMIN_EMAIL', 'admin@demo.example');
    signInSupabaseUser(devUser({ email: 'admin@demo.example' }), profileFor('admin'), 'aal1');
    expect(await getSiteSession()).toMatchObject({ role: 'admin', demo: true });
  });
});

describe('developer MFA', () => {
  it('a developer at AAL1 is only their profile role', async () => {
    vi.stubEnv('DEVELOPER_EMAILS', DEV_EMAIL);
    signInSupabaseUser(devUser(), profileFor('student'), 'aal1');
    setRequestCookies({ [DEV_ROLE_COOKIE]: 'admin' });
    const session = await getSiteSession();
    expect(session).toMatchObject({ role: 'student' });
    expect(session?.developer).toBeUndefined();
    expect((await adminEventsGET()).status).toBe(403);
  });

  it('a developer at AAL2 gets the developer view', async () => {
    vi.stubEnv('DEVELOPER_EMAILS', DEV_EMAIL);
    signInSupabaseUser(devUser(), profileFor('student'), 'aal2');
    setRequestCookies({ [DEV_ROLE_COOKIE]: 'admin' });
    expect(await getSiteSession()).toMatchObject({ role: 'admin', developer: true });
  });
});

describe('mfaStepFor', () => {
  it('picks the login step', () => {
    expect(mfaStepFor('admin', { current: 'aal2', next: 'aal2' })).toBe('none');
    expect(mfaStepFor('student', { current: 'aal1', next: 'aal2' })).toBe('verify');
    expect(mfaStepFor('admin', { current: 'aal1', next: 'aal1' })).toBe('enroll');
    expect(mfaStepFor('student', { current: 'aal1', next: 'aal1' })).toBe('none');
  });
});
