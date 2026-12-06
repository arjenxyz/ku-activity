import { describe, expect, it } from 'vitest';
import {
  checkPhone,
  cleanNational,
  countryOptions,
  formatNational,
  formatPhone,
  formatStoredPhone,
  maxNationalLength,
  mobileLengths,
  normalizePhone,
  phoneProblemText,
  splitInternational,
  splitStoredPhone,
} from '@/lib/phone';
import { validateProfilePatch } from '@/lib/profile/validate';

describe('Turkish numbers', () => {
  it('accepts exactly 10 national digits starting with 5', () => {
    expect(mobileLengths('TR')).toEqual([10]);
    expect(checkPhone('TR', '5349685687')).toMatchObject({ ok: true, e164: '+905349685687' });
    expect(checkPhone('TR', '05349685687')).toMatchObject({ ok: true, e164: '+905349685687' });
  });

  it('rejects one digit too few or too many', () => {
    expect(checkPhone('TR', '534968568')).toMatchObject({ ok: false, reason: 'too_short' });
    expect(checkPhone('TR', '53496856871')).toMatchObject({ ok: false, reason: 'too_long' });
  });

  it('rejects landlines and nonsense', () => {
    expect(checkPhone('TR', '2121234567')).toMatchObject({ ok: false, reason: 'invalid' });
    expect(checkPhone('TR', '')).toMatchObject({ ok: false, reason: 'required' });
  });

  it('formats as +90 534 968 5687 and never lets the input grow past 10 digits', () => {
    expect(formatPhone('TR', '5349685687')).toBe('+90 534 968 5687');
    expect(formatNational('TR', '53496')).toBe('534 96');
    expect(cleanNational('0534 968 56 87 99', 'TR')).toBe('5349685687');
    expect(maxNationalLength('TR')).toBe(10);
  });
});

describe('country detection from +code', () => {
  it.each([
    ['+90 534 968 56 87', 'TR', '5349685687'],
    ['0090 534 968 56 87', 'TR', '5349685687'],
    ['+49 1512 3456789', 'DE', '15123456789'],
    ['+44 7911 123456', 'GB', '7911123456'],
    ['+994 50 123 45 67', 'AZ', '501234567'],
    ['+1 415 555 2671', 'US', '4155552671'],
  ])('%s → %s', (raw, country, national) => {
    expect(splitInternational(raw)).toEqual({ country, national });
    expect(normalizePhone(raw)).toMatchObject({ ok: true, country });
  });

  it('cuts extra digits while typing but the server rejects them', () => {
    expect(splitInternational('+994 50 123 45 67 8')).toEqual({ country: 'AZ', national: '501234567' });
    expect(normalizePhone('+994 50 123 45 67 8')).toMatchObject({ ok: false, reason: 'too_long' });
    expect(normalizePhone('+994 50 123 45')).toMatchObject({ ok: false, reason: 'too_short' });
  });
});

describe('normalizePhone (server)', () => {
  it('stores E.164 from local and legacy formats', () => {
    for (const raw of ['0534 968 56 87', '5349685687', '905349685687', '+90 (534) 968-56-87']) {
      expect(normalizePhone(raw)).toMatchObject({ ok: true, e164: '+905349685687' });
    }
  });

  it('refuses letters and other junk', () => {
    expect(normalizePhone('534abc5687')).toMatchObject({ ok: false, reason: 'invalid' });
    expect(normalizePhone('<script>')).toMatchObject({ ok: false });
  });

  it('profile validation stores E.164 and explains length problems in Turkish', () => {
    const base = { firstName: 'Ayşe', lastName: 'Yılmaz', department: 'Turizm İşletmeciliği', classYear: '3' };
    const ok = validateProfilePatch({ ...base, phone: '+44 7911 123456' });
    if (ok.ok) expect(ok.data.phone).toBe('+447911123456');
    const bad = validateProfilePatch({ ...base, phone: '0534 968 56' });
    expect(bad).toMatchObject({ ok: false, field: 'phone' });
    if (!bad.ok) expect(bad.error).toContain('Eksik hane');
  });
});

describe('display helpers', () => {
  it('reads old and new stored values', () => {
    expect(splitStoredPhone('5320000184')).toEqual({ country: 'TR', national: '5320000184' });
    expect(splitStoredPhone('+447911123456')).toEqual({ country: 'GB', national: '7911123456' });
    expect(formatStoredPhone('+905349685687')).toBe('+90 534 968 5687');
  });

  it('lists Turkey first with flag and dial code, names in the site language', () => {
    const tr = countryOptions('tr');
    expect(tr[0]).toMatchObject({ code: 'TR', dial: '90', flag: '🇹🇷', name: 'Türkiye' });
    expect(countryOptions('en').find((c) => c.code === 'DE')?.name).toBe('Germany');
    expect(tr.length).toBeGreaterThan(200);
  });

  it('error texts in both languages', () => {
    expect(phoneProblemText('too_long', 'TR', 'tr')).toBe('Fazla hane var. +90 cep numaraları 10 hanelidir.');
    expect(phoneProblemText('too_short', 'TR', 'en')).toBe('Too few digits. +90 mobile numbers have 10 digits.');
  });
});

describe('formatNational per country', () => {
  it.each([
    ['GB', '7911123456', '7911 123456'],
    ['DE', '15123456789', '1512 3456789'],
    ['US', '4155552671', '(415) 555-2671'],
    ['AZ', '501234567', '50 123 45 67'],
    ['FR', '612345678', '6 12 34 56 78'],
  ] as const)('%s %s → %s', (country, national, expected) => {
    expect(formatNational(country, national)).toBe(expected);
  });
});
