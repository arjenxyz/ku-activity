/** SEC-02: demo login signs into real demo accounts from server env; no cookie demo session. */
import { describe, expect, it, vi } from 'vitest';
import { jsonRequest } from '../helpers';
import { stubAuthClient } from './helpers';
import { POST as demoLoginPOST } from '@/app/api/demo/login/route';
import { POST as demoLogoutPOST } from '@/app/api/demo/logout/route';
import { demoCredentials, isDemoEmail } from '@/lib/demo/session';
import { getSiteSession } from '@/lib/auth/get-site-session';
import { signInSupabaseUser } from '../helpers/supabase-user';

const login = (role: unknown) => demoLoginPOST(jsonRequest('/api/demo/login', 'POST', { role }));

function demoEnv() {
  vi.stubEnv('DEMO_MODE', 'true');
  vi.stubEnv('DEMO_ADMIN_EMAIL', 'Admin@Demo.Example');
  vi.stubEnv('DEMO_ADMIN_PASSWORD', 'admin-demo-pass-1');
  vi.stubEnv('DEMO_STAFF_EMAIL', 'staff@demo.example');
  vi.stubEnv('DEMO_STAFF_PASSWORD', 'staff-demo-pass-1');
  vi.stubEnv('DEMO_STUDENT_EMAIL', 'student@demo.example');
  vi.stubEnv('DEMO_STUDENT_PASSWORD', 'student-demo-pass-1');
}

describe('POST /api/demo/login', () => {
  it('is 404 when demo mode is off, and never calls Supabase', async () => {
    demoEnv();
    vi.stubEnv('DEMO_MODE', 'false');
    const calls = stubAuthClient();
    const res = await login('admin');
    expect(res.status).toBe(404);
    expect(calls.signIn).toHaveLength(0);
  });

  it('signs in with the matching role account from server env', async () => {
    demoEnv();
    const calls = stubAuthClient({ profile: { role: 'staff', full_name: 'Demo Görevli', is_active: true } });
    const res = await login('staff');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ role: 'staff', name: 'Demo Görevli' });
    expect(calls.signIn).toEqual([{ email: 'staff@demo.example', password: 'staff-demo-pass-1' }]);
  });

  it('never sends the demo password to the client', async () => {
    demoEnv();
    stubAuthClient({ profile: { role: 'admin', full_name: 'Demo Admin', is_active: true } });
    const res = await login('admin');
    const text = await res.text();
    expect(text).not.toContain('admin-demo-pass-1');
    expect(res.headers.get('set-cookie') ?? '').not.toContain('admin-demo-pass-1');
  });

  it('missing env gives 500 without naming the variable', async () => {
    demoEnv();
    vi.stubEnv('DEMO_STUDENT_PASSWORD', '');
    const calls = stubAuthClient();
    const res = await login('student');
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(text).not.toMatch(/DEMO_|PASSWORD|EMAIL/);
    expect(calls.signIn).toHaveLength(0);
  });

  it('a failed sign-in gives a generic 500', async () => {
    demoEnv();
    stubAuthClient({ signInError: { message: 'Invalid login credentials', code: 'invalid_credentials' } });
    const res = await login('admin');
    expect(res.status).toBe(500);
    expect(await res.text()).not.toMatch(/invalid/i);
  });

  it('signs out again when the demo profile is missing', async () => {
    demoEnv();
    const calls = stubAuthClient({ profile: null });
    expect((await login('admin')).status).toBe(500);
    expect(calls.signOut).toBe(1);
  });

  it('rejects an unknown role with 400', async () => {
    demoEnv();
    stubAuthClient();
    expect((await login('root')).status).toBe(400);
  });

  it('sets no legacy demo cookie', async () => {
    demoEnv();
    stubAuthClient({ profile: { role: 'student', full_name: 'Ayşe', is_active: true } });
    const res = await login('student');
    expect(res.headers.get('set-cookie') ?? '').not.toContain('ems_demo_role');
  });
});

describe('POST /api/demo/logout', () => {
  it('signs out of Supabase', async () => {
    const calls = stubAuthClient();
    const res = await demoLogoutPOST();
    expect(res.status).toBe(200);
    expect(calls.signOut).toBe(1);
  });
});

describe('demo flag on the session', () => {
  it('isDemoEmail needs DEMO_MODE=true and an exact configured e-mail', () => {
    demoEnv();
    expect(isDemoEmail('admin@demo.example')).toBe(true);
    expect(isDemoEmail('ADMIN@demo.example ')).toBe(true);
    expect(isDemoEmail('other@demo.example')).toBe(false);
    vi.stubEnv('DEMO_MODE', 'false');
    expect(isDemoEmail('admin@demo.example')).toBe(false);
  });

  it('demoCredentials returns null when either value is missing', () => {
    vi.stubEnv('DEMO_ADMIN_EMAIL', 'a@b.example');
    vi.stubEnv('DEMO_ADMIN_PASSWORD', '');
    expect(demoCredentials('admin')).toBeNull();
  });

  it('getSiteSession marks a real demo account as demo, others not', async () => {
    demoEnv();
    const id = '33333333-3333-4333-8333-333333333333';
    signInSupabaseUser(
      { id, email: 'student@demo.example', email_confirmed_at: '2026-12-01T00:00:00Z' },
      { id, full_name: 'Ayşe', email: 'student@demo.example', role: 'student', is_active: true },
    );
    const demo = await getSiteSession();
    expect(demo).toMatchObject({ userId: id, role: 'student', demo: true });
    expect(demo!.userId.startsWith('demo-')).toBe(false); // isLegacyDemo is false: real accounts can write

    signInSupabaseUser(
      { id, email: 'someone@example.test', email_confirmed_at: '2026-12-01T00:00:00Z' },
      { id, full_name: 'Biri', email: 'someone@example.test', role: 'student', is_active: true },
    );
    expect(await getSiteSession()).toMatchObject({ demo: false });

    vi.stubEnv('DEMO_MODE', 'false');
    signInSupabaseUser(
      { id, email: 'student@demo.example', email_confirmed_at: '2026-12-01T00:00:00Z' },
      { id, full_name: 'Ayşe', email: 'student@demo.example', role: 'student', is_active: true },
    );
    expect(await getSiteSession()).toMatchObject({ demo: false });
  });
});
