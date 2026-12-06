/**
 * SEC-01 regression tests (forged cookies, demo login gate) against the real
 * getSiteSession(): no mockSession() here, cookies come from setRequestCookies().
 * Ownership: SEC-02 owns this file when it rewrites the session code; it may
 * adapt these tests but must keep equivalent coverage.
 */
import { describe, expect, it, vi } from 'vitest';
import { setRequestCookies, jsonRequest } from '../helpers';
import { DEMO_COOKIE, signDemoCookie } from '@/lib/auth/demo-cookie';
import { GET as adminEventsGET } from '@/app/api/admin/events/route';
import { POST as demoLoginPOST } from '@/app/api/demo/login/route';
import { GET as sessionGET } from '@/app/api/session/route';

describe('forged demo cookies', () => {
  it('ems_demo_role=admin (unsigned) gives 401 on GET /api/admin/events, demo mode on', async () => {
    vi.stubEnv('DEMO_MODE', 'true');
    vi.stubEnv('DEMO_SESSION_SECRET', 'unit-test-demo-secret');
    setRequestCookies({ [DEMO_COOKIE]: 'admin' });
    const res = await adminEventsGET();
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'UNAUTHORIZED' });
  });

  it('ems_demo_role=admin gives 401 with demo mode off', async () => {
    vi.stubEnv('DEMO_MODE', 'false');
    setRequestCookies({ [DEMO_COOKIE]: 'admin' });
    expect((await adminEventsGET()).status).toBe(401);
  });

  it('a tampered signed cookie is rejected', async () => {
    vi.stubEnv('DEMO_MODE', 'true');
    vi.stubEnv('DEMO_SESSION_SECRET', 'unit-test-demo-secret');
    const student = (await signDemoCookie('student'))!;
    const [, issued, sig] = student.split('.');
    setRequestCookies({ [DEMO_COOKIE]: `admin.${issued}.${sig}` });
    expect((await adminEventsGET()).status).toBe(401);
    const session = await (await sessionGET()).json();
    expect(session).toEqual({ session: null });
  });

  it('a validly signed student cookie gets 403, a signed admin cookie 200', async () => {
    vi.stubEnv('DEMO_MODE', 'true');
    vi.stubEnv('DEMO_SESSION_SECRET', 'unit-test-demo-secret');
    setRequestCookies({ [DEMO_COOKIE]: (await signDemoCookie('student'))! });
    expect((await adminEventsGET()).status).toBe(403);
    setRequestCookies({ [DEMO_COOKIE]: (await signDemoCookie('admin'))! });
    expect((await adminEventsGET()).status).toBe(200);
  });
});

describe('POST /api/demo/login', () => {
  it('is 404 when demo mode is off', async () => {
    vi.stubEnv('DEMO_MODE', 'false');
    vi.stubEnv('DEMO_SESSION_SECRET', 'unit-test-demo-secret');
    const res = await demoLoginPOST(jsonRequest('/api/demo/login', 'POST', { role: 'admin' }));
    expect(res.status).toBe(404);
    expect(res.headers.get('set-cookie')).toBeNull();
  });

  it('is 404 when the secret is missing', async () => {
    vi.stubEnv('DEMO_MODE', 'true');
    vi.stubEnv('DEMO_SESSION_SECRET', '');
    const res = await demoLoginPOST(jsonRequest('/api/demo/login', 'POST', { role: 'admin' }));
    expect(res.status).toBe(404);
  });

  it('sets a signed httpOnly cookie when demo mode is on', async () => {
    vi.stubEnv('DEMO_MODE', 'true');
    vi.stubEnv('DEMO_SESSION_SECRET', 'unit-test-demo-secret');
    const res = await demoLoginPOST(jsonRequest('/api/demo/login', 'POST', { role: 'staff' }));
    expect(res.status).toBe(200);
    const cookie = res.headers.get('set-cookie') ?? '';
    expect(cookie).toMatch(new RegExp(`^${DEMO_COOKIE}=staff\\.\\d+\\.`));
    expect(cookie.toLowerCase()).toContain('httponly');
  });

  it('rejects an unknown role with 400', async () => {
    vi.stubEnv('DEMO_MODE', 'true');
    vi.stubEnv('DEMO_SESSION_SECRET', 'unit-test-demo-secret');
    const res = await demoLoginPOST(jsonRequest('/api/demo/login', 'POST', { role: 'root' }));
    expect(res.status).toBe(400);
  });
});
