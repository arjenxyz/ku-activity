import { describe, expect, it } from 'vitest';
import {
  decryptCheckinToken,
  encryptCheckinToken,
  generateCheckinToken,
  generateManualCode,
  hashCheckinToken,
  isManualCheckinCode,
  normalizeManualCode,
} from '@/lib/checkin-token';

describe('check-in token', () => {
  it('round-trips through encrypt/decrypt and hashes consistently', () => {
    const { token, tokenHash, tokenEncrypted } = generateCheckinToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(tokenHash).toBe(hashCheckinToken(token));
    expect(tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(decryptCheckinToken(tokenEncrypted)).toBe(token);
  });

  it('uses a fresh IV per encryption', () => {
    const token = 'same-token';
    expect(encryptCheckinToken(token)).not.toBe(encryptCheckinToken(token));
  });

  it('rejects a tampered or truncated blob', () => {
    const blob = encryptCheckinToken('abc');
    const bytes = Buffer.from(blob, 'base64url');
    bytes[bytes.length - 1] ^= 0xff;
    expect(() => decryptCheckinToken(bytes.toString('base64url'))).toThrow();
    expect(() => decryptCheckinToken('short')).toThrow();
  });

  it('cannot decrypt with a different secret', () => {
    const blob = encryptCheckinToken('abc');
    const previous = process.env.CHECKIN_TOKEN_SECRET;
    process.env.CHECKIN_TOKEN_SECRET = 'another-secret';
    try {
      expect(() => decryptCheckinToken(blob)).toThrow();
    } finally {
      process.env.CHECKIN_TOKEN_SECRET = previous;
    }
  });
});

describe('manual check-in code', () => {
  it('generates EMS-XXXXXX codes from the unambiguous alphabet', () => {
    for (let i = 0; i < 200; i += 1) {
      const code = generateManualCode();
      expect(code).toMatch(/^EMS-[A-HJ-NP-Z2-9]{6}$/);
      expect(isManualCheckinCode(code)).toBe(true);
    }
  });

  it('normalizes case and spaces', () => {
    expect(normalizeManualCode('  ems-7f3a 9c ')).toBe('EMS-7F3A9C');
    expect(isManualCheckinCode('ems-7f3a9c')).toBe(true);
  });

  it('rejects ambiguous characters and wrong shapes', () => {
    expect(isManualCheckinCode('EMS-7F3A9O')).toBe(false); // O is excluded
    expect(isManualCheckinCode('EMS-7F3A91')).toBe(false); // 1 is excluded
    expect(isManualCheckinCode('EMS-7F3A9')).toBe(false);
    expect(isManualCheckinCode('XYZ-7F3A9C')).toBe(false);
  });
});
