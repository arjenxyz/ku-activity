/**
 * Session regression tests against the real getSiteSession(): no mockSession() here.
 * SEC-02 removed the cookie demo session (`ems_demo_role`). These tests keep SEC-01's coverage:
 * whatever a client puts in that cookie (plain role, old signed format, tampered signature)
 * must grant nothing, with demo mode on or off.
 */
import { describe, expect, it, vi } from 'vitest';
import { setRequestCookies } from '../helpers';
import { GET as adminEventsGET } from '@/app/api/admin/events/route';
import { GET as sessionGET } from '@/app/api/session/route';
import { GET as profileGET } from '@/app/api/profile/route';

const LEGACY_COOKIE = 'ems_demo_role';
const FORGED = ['admin', 'admin.1765000000.c2lnbmF0dXJl', 'student.1765000000.AAAA', 'staff'];

describe('forged legacy demo cookies', () => {
  for (const demoMode of ['true', 'false']) {
    it(`grant nothing with DEMO_MODE=${demoMode}`, async () => {
      vi.stubEnv('DEMO_MODE', demoMode);
      for (const value of FORGED) {
        setRequestCookies({ [LEGACY_COOKIE]: value });
        const res = await adminEventsGET();
        expect(res.status).toBe(401);
        expect(await res.json()).toEqual({ error: 'UNAUTHORIZED' });
        expect(await (await sessionGET()).json()).toEqual({ session: null });
        expect((await profileGET()).status).toBe(401);
      }
    });
  }
});
