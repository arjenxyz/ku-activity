/**
 * SEC-01 regression tests (demo cookie signing).
 * Ownership: SEC-02 owns this file when it rewrites the session code; it may
 * adapt these tests but must keep equivalent coverage.
 */
import { describe, expect, it, vi } from 'vitest';
import { signDemoCookie, verifyDemoCookie, isDemoModeEnabled } from '@/lib/auth/demo-cookie';

function enableDemo(secret = 'unit-test-demo-secret') {
  vi.stubEnv('DEMO_MODE', 'true');
  vi.stubEnv('DEMO_SESSION_SECRET', secret);
}

describe('demo cookie', () => {
  it('is off unless DEMO_MODE=true and a secret is set', async () => {
    vi.stubEnv('DEMO_MODE', 'true');
    vi.stubEnv('DEMO_SESSION_SECRET', '');
    expect(isDemoModeEnabled()).toBe(false);
    expect(await signDemoCookie('admin')).toBeNull();
    vi.stubEnv('DEMO_MODE', 'false');
    vi.stubEnv('DEMO_SESSION_SECRET', 'x');
    expect(isDemoModeEnabled()).toBe(false);
  });

  it('round-trips a signed cookie', async () => {
    enableDemo();
    const value = await signDemoCookie('staff');
    expect(value).toMatch(/^staff\.\d+\.[A-Za-z0-9_-]{43}$/);
    expect(await verifyDemoCookie(value)).toBe('staff');
  });

  it('rejects an unsigned legacy value', async () => {
    enableDemo();
    expect(await verifyDemoCookie('admin')).toBeNull();
  });

  it('rejects a cookie whose role was changed', async () => {
    enableDemo();
    const value = (await signDemoCookie('student'))!;
    const [, issued, sig] = value.split('.');
    expect(await verifyDemoCookie(`admin.${issued}.${sig}`)).toBeNull();
  });

  it('rejects a tampered signature', async () => {
    enableDemo();
    const value = (await signDemoCookie('admin'))!;
    // Flip a character inside the signature: the last base64url character also carries 2 padding
    // bits, so changing only those would decode to the same bytes and make this test flaky.
    const i = value.length - 5;
    const swapped = value[i] === 'A' ? 'B' : 'A';
    expect(await verifyDemoCookie(value.slice(0, i) + swapped + value.slice(i + 1))).toBeNull();
  });

  it('rejects a cookie signed with another secret', async () => {
    enableDemo('secret-one');
    const value = await signDemoCookie('admin');
    enableDemo('secret-two');
    expect(await verifyDemoCookie(value)).toBeNull();
  });

  it('rejects expired cookies and all cookies once demo mode is off', async () => {
    enableDemo();
    const issuedMs = Date.now() - 8 * 24 * 60 * 60 * 1000;
    expect(await verifyDemoCookie(await signDemoCookie('admin', issuedMs))).toBeNull();
    const fresh = await signDemoCookie('admin');
    vi.stubEnv('DEMO_MODE', 'false');
    expect(await verifyDemoCookie(fresh)).toBeNull();
  });
});
