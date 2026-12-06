import { describe, expect, it } from 'vitest';
import { jsonRequest, mockSession, SESSIONS } from '../helpers';
import { getSiteSession } from '@/lib/auth/get-site-session';

describe('harness', () => {
  it('mockSession controls getSiteSession', async () => {
    expect(await getSiteSession()).toBeNull();
    mockSession(SESSIONS.admin);
    expect((await getSiteSession())?.role).toBe('admin');
  });
  it('jsonRequest builds a Request', async () => {
    const req = jsonRequest('/api/x', 'POST', { a: 1 });
    expect(await req.json()).toEqual({ a: 1 });
  });
});
