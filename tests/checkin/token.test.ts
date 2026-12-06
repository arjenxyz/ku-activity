import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CheckinConfigError,
  decryptCheckinToken,
  encryptCheckinToken,
  generateCheckinToken,
  generateOpaqueToken,
  hashCheckinToken,
  isManualCheckinCode,
  normalizeManualCode,
} from '@/lib/checkin-token';

const LONG_SECRET = 'x'.repeat(48);

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('check-in token', () => {
  it('round-trips and hashes', () => {
    const { token, tokenHash, tokenEncrypted } = generateCheckinToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(tokenHash).toBe(hashCheckinToken(token));
    expect(decryptCheckinToken(tokenEncrypted)).toBe(token);
  });

  it('normalises manual codes', () => {
    expect(normalizeManualCode(' ems-7f3a 9c ')).toBe('EMS-7F3A9C');
    expect(isManualCheckinCode('ems 7f3a9c')).toBe(false);
    expect(isManualCheckinCode('ems-7f3a9c')).toBe(true);
  });
});

describe('generateOpaqueToken', () => {
  it('returns 32 random bytes base64url and the SHA-256 hex hash', () => {
    const a = generateOpaqueToken();
    const b = generateOpaqueToken();
    expect(a.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(a.token, 'base64url')).toHaveLength(32);
    expect(a.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(a.tokenHash).toBe(hashCheckinToken(a.token));
    expect(a.token).not.toBe(b.token);
    expect(Object.keys(a).sort()).toEqual(['token', 'tokenHash']);
  });
});

describe('key handling', () => {
  it('throws a clear configuration error in production without a secret', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('CHECKIN_TOKEN_SECRET', '');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-must-not-be-used-as-a-fallback');
    expect(() => encryptCheckinToken('abc')).toThrow(CheckinConfigError);
    expect(() => encryptCheckinToken('abc')).toThrow(/CHECKIN_TOKEN_SECRET/);
    expect(() => generateCheckinToken()).toThrow(CheckinConfigError);
  });

  it('rejects a short secret in production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('CHECKIN_TOKEN_SECRET', 'short-secret');
    expect(() => encryptCheckinToken('abc')).toThrow(CheckinConfigError);
  });

  it('works in production with a 32+ character secret', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('CHECKIN_TOKEN_SECRET', LONG_SECRET);
    expect(decryptCheckinToken(encryptCheckinToken('abc'))).toBe('abc');
  });

  it('does not fall back to the service role key', () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('CHECKIN_TOKEN_SECRET', '');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', LONG_SECRET);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const blob = encryptCheckinToken('abc');
    vi.stubEnv('CHECKIN_TOKEN_SECRET', LONG_SECRET);
    expect(() => decryptCheckinToken(blob)).toThrow();
  });

  it('uses a fixed dev key without a secret and warns once', async () => {
    vi.resetModules();
    const mod = await import('@/lib/checkin-token');
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('CHECKIN_TOKEN_SECRET', '');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const blob = mod.encryptCheckinToken('abc');
    expect(mod.decryptCheckinToken(blob)).toBe('abc');
    mod.encryptCheckinToken('def');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).not.toContain('abc');
  });
});
