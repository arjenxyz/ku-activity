import { describe, expect, it } from 'vitest';
import { firstName, formatIban, formatMoney, formatRange, formatTime, relativeDay } from '@/lib/email/format';
import { createPreferencesToken, verifyPreferencesToken } from '@/lib/email/links';
import { isAllowedRecipient } from '@/lib/email/config';

const SECRET = 'test-email-link-secret-0123456789abcdef';
const ID = '00000000-0000-4000-8000-000000000002';

describe('e-mail formatting', () => {
  it('uses Istanbul time with a dot between hours and minutes', () => {
    expect(formatTime('2027-04-17T06:30:00Z')).toBe('09.30');
    expect(formatTime('2027-04-17T21:05:00Z')).toBe('00.05');
  });

  it('says bugün / yarın relative to Istanbul days', () => {
    const now = new Date('2027-04-16T20:30:00Z'); // 23.30 in Istanbul
    expect(relativeDay('2027-04-16T20:45:00Z', now)).toBe('bugün');
    expect(relativeDay('2027-04-16T21:30:00Z', now)).toBe('yarın'); // 00.30 next day
    expect(relativeDay('2027-04-20T08:00:00Z', now)).toMatch(/20 Nisan/);
  });

  it('formats ranges, money, IBAN and first names', () => {
    expect(formatRange('2027-04-17T06:30:00Z', '2027-04-17T19:00:00Z')).toBe('17 Nisan 2027 Cumartesi · 09.30 – 22.00');
    expect(formatRange('2027-04-17T06:30:00Z', '2027-04-18T19:00:00Z')).toContain('18 Nisan 2027 Pazar · 22.00');
    expect(formatMoney(1250)).toMatch(/1\.250/);
    expect(formatMoney('150.50')).toMatch(/150,50/);
    expect(formatIban('tr120006400000112345678901')).toBe('TR12 0006 4000 0011 2345 6789 01');
    expect(firstName('  Ayşe Nur Yılmaz ')).toBe('Ayşe');
    expect(firstName('ayse@example.com')).toBeNull();
  });
});

describe('preferences links', () => {
  it('round-trips a signed token and rejects tampering', () => {
    const token = createPreferencesToken(ID, SECRET);
    expect(verifyPreferencesToken(token, SECRET)).toBe(ID);
    expect(verifyPreferencesToken(token, `${SECRET}x`)).toBeNull();
    expect(verifyPreferencesToken(token.replace(ID, '00000000-0000-4000-8000-000000000003'), SECRET)).toBeNull();
    expect(verifyPreferencesToken(`${token}.extra`, SECRET)).toBeNull();
    expect(verifyPreferencesToken(token, null)).toBeNull();
    expect(verifyPreferencesToken('', SECRET)).toBeNull();
  });
});

describe('recipient allowlist', () => {
  it('allows everyone when empty and matches addresses or @domains otherwise', () => {
    expect(isAllowedRecipient('a@b.com', [])).toBe(true);
    expect(isAllowedRecipient('Test@Team.dev', ['@team.dev'])).toBe(true);
    expect(isAllowedRecipient('a@b.com', ['@team.dev', 'c@b.com'])).toBe(false);
    expect(isAllowedRecipient('c@b.com', ['@team.dev', 'c@b.com'])).toBe(true);
  });
});
