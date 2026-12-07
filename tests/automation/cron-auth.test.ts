import { afterEach, describe, expect, it, vi } from 'vitest';
import { authorizeCronRequest, constantTimeEquals } from '@/lib/cron-auth';

function req(headers: Record<string, string> = {}) {
  return new Request('https://bulusuruz.example/api/cron/maintenance', { headers });
}

describe('constantTimeEquals', () => {
  it('compares strings of any length without throwing', () => {
    expect(constantTimeEquals('abc', 'abc')).toBe(true);
    expect(constantTimeEquals('abc', 'abd')).toBe(false);
    expect(constantTimeEquals('abc', 'abcd')).toBe(false);
    expect(constantTimeEquals('', '')).toBe(true);
    expect(constantTimeEquals('ğüş', 'ğüş')).toBe(true);
  });
});

describe('authorizeCronRequest', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('accepts the bearer secret and the Vercel header only', () => {
    vi.stubEnv('CRON_SECRET', 'test-cron-secret');
    expect(authorizeCronRequest(req({ authorization: 'Bearer test-cron-secret' }))).toBe(true);
    expect(authorizeCronRequest(req({ 'x-vercel-cron-secret': 'test-cron-secret' }))).toBe(true);
    expect(authorizeCronRequest(req({ authorization: 'Bearer test-cron-secreT' }))).toBe(false);
    expect(authorizeCronRequest(req({ authorization: 'test-cron-secret' }))).toBe(false);
    expect(authorizeCronRequest(req({ 'x-vercel-cron-secret': '' }))).toBe(false);
    expect(authorizeCronRequest(req())).toBe(false);
  });

  it('never accepts the secret in the URL', () => {
    vi.stubEnv('CRON_SECRET', 'test-cron-secret');
    expect(authorizeCronRequest(new Request('https://x.example/api/cron/maintenance?secret=test-cron-secret'))).toBe(false);
  });

  it('without CRON_SECRET only development is open', () => {
    vi.stubEnv('CRON_SECRET', '');
    vi.stubEnv('NODE_ENV', 'production');
    expect(authorizeCronRequest(req({ authorization: 'Bearer ' }))).toBe(false);
    vi.stubEnv('NODE_ENV', 'development');
    expect(authorizeCronRequest(req())).toBe(true);
  });
});
