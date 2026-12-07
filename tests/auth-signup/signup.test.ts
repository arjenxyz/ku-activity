/** SEC-02: POST /api/auth/signup (server-side rules, metadata, no account enumeration). */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonRequest } from '../helpers';
import { stubAdminProfiles, stubAuthClient, VALID } from './helpers';
import { POST as signupPOST } from '@/app/api/auth/signup/route';
import { safeNextPath, signupPasswordProblem, validateSignup } from '@/lib/auth/signup';
import { LEGAL_VERSION } from '@/lib/legal/version';

beforeEach(() => stubAdminProfiles([]));

const post = (body: unknown) => signupPOST(jsonRequest('/api/auth/signup', 'POST', body));

describe('validateSignup', () => {
  it('accepts a valid form and normalizes fields', () => {
    const result = validateSignup(VALID);
    expect(result).toEqual({
      ok: true,
      data: {
        email: 'ayse@example.test',
        password: 'guvenli1234',
        fullName: 'Ayşe Yılmaz',
        studentNo: '202100184',
        department: 'Turizm İşletmeciliği',
        classYear: '2',
        phone: '+905349685687',
        locale: 'tr',
      },
    });
  });

  it.each([
    ['firstName', { firstName: '' }],
    ['lastName', { lastName: 'x1' }],
    ['email', { email: 'not-an-email' }],
    ['password', { password: 'short1' }],
    ['password', { password: 'onlyletterslong' }],
    ['password', { password: '12345678901' }],
    ['studentNo', { studentNo: 'a' }],
    ['studentNo', { studentNo: 'ab$cd' }],
    ['department', { department: 'Uydurma Bölüm' }],
    ['otherDepartment', { department: 'Diğer', otherDepartment: '' }],
    ['classYear', { classYear: '9' }],
    ['phone', { phone: '123' }],
    ['kvkkConsent', { kvkkConsent: false }],
    ['kvkkConsent', { kvkkConsent: 'true' }],
    ['termsAccepted', { termsAccepted: false }],
    ['termsAccepted', { termsAccepted: undefined }],
  ])('rejects bad %s', (field, patch) => {
    const result = validateSignup({ ...VALID, ...patch });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.field).toBe(field);
  });

  it('phone is optional', () => {
    const result = validateSignup({ ...VALID, phone: '' });
    expect(result.ok && result.data.phone).toBeNull();
  });

  it('accepts free-form student numbers (3-32 letters, digits, - / .)', () => {
    expect(validateSignup({ ...VALID, studentNo: 'ab-12/34.c' }).ok).toBe(true);
    expect(validateSignup({ ...VALID, studentNo: 'X'.repeat(33) }).ok).toBe(true); // trimmed to 32
  });

  it('enforces the e-mail domain allow-list', () => {
    expect(validateSignup(VALID, { allowedDomains: ['ogr.ornek.edu.tr'] }).ok).toBe(false);
    expect(validateSignup({ ...VALID, email: 'a.b@ogr.ornek.edu.tr' }, { allowedDomains: ['ogr.ornek.edu.tr'] }).ok).toBe(true);
    expect(validateSignup(VALID, { allowedDomains: [] }).ok).toBe(true);
  });

  it('password rule: 10+ chars with a letter and a digit', () => {
    expect(signupPasswordProblem('abcdefgh12')).toBeNull();
    expect(signupPasswordProblem('abcdefg12')).not.toBeNull();
  });
});

describe('POST /api/auth/signup', () => {
  it('calls signUp with only whitelisted metadata (no role) and the callback URL', async () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://app.example.test/');
    vi.stubEnv('KVKK_CONSENT_VERSION', '2026-12-01');
    const calls = stubAuthClient();
    const res = await post({ ...VALID, role: 'admin', is_active: true, raw_user_meta_data: { role: 'admin' } });
    expect(res.status).toBe(200);
    expect(calls.signUp).toHaveLength(1);
    const [call] = calls.signUp;
    expect(call!.email).toBe('ayse@example.test');
    expect(call!.options?.emailRedirectTo).toBe('https://app.example.test/auth/callback');
    expect(call!.options?.data).toEqual({
      full_name: 'Ayşe Yılmaz',
      student_no: '202100184',
      department: 'Turizm İşletmeciliği',
      class_year: '2',
      phone: '+905349685687',
      kvkk_consent_version: '2026-12-01',
      terms_version: LEGAL_VERSION,
      terms_accepted_at: expect.any(String),
      locale: 'tr',
    });
    expect(JSON.stringify(call!.options?.data)).not.toMatch(/role|admin/);
  });

  it('falls back to the request origin when NEXT_PUBLIC_APP_URL is empty', async () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', '');
    const calls = stubAuthClient();
    await post({ ...VALID, locale: 'en' });
    expect(calls.signUp[0]!.options?.emailRedirectTo).toBe('http://localhost:3000/auth/callback');
    expect(calls.signUp[0]!.options?.data?.locale).toBe('en');
  });

  it('answers the same for a new and an already registered e-mail', async () => {
    stubAuthClient();
    const fresh = await post(VALID);
    stubAuthClient({ signUpError: { message: 'User already registered', code: 'user_already_exists', status: 422 } });
    const existing = await post(VALID);
    expect(existing.status).toBe(fresh.status);
    expect(await existing.json()).toEqual(await fresh.json());
  });

  it('rejects a disallowed domain before calling Supabase', async () => {
    vi.stubEnv('ALLOWED_EMAIL_DOMAINS', 'ogr.ornek.edu.tr, @ornek.edu.tr');
    const calls = stubAuthClient();
    const res = await post(VALID);
    expect(res.status).toBe(400);
    expect((await res.json()).field).toBe('email');
    expect(calls.signUp).toHaveLength(0);
    expect((await post({ ...VALID, email: 'x.y@ornek.edu.tr' })).status).toBe(200);
  });

  it('rejects signup without KVKK consent', async () => {
    const calls = stubAuthClient();
    const res = await post({ ...VALID, kvkkConsent: undefined });
    expect(res.status).toBe(400);
    expect((await res.json()).field).toBe('kvkkConsent');
    expect(calls.signUp).toHaveLength(0);
  });

  it('reports a taken student number from the pre-check', async () => {
    stubAdminProfiles(['202100184']);
    const calls = stubAuthClient();
    const res = await post(VALID);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'Bu öğrenci numarası zaten kayıtlı', field: 'studentNo' });
    expect(calls.signUp).toHaveLength(0);
  });

  it('maps the trigger unique violation to the same message', async () => {
    stubAuthClient({ signUpError: { message: 'Database error saving new user', status: 500 } });
    const res = await post(VALID);
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe('Bu öğrenci numarası zaten kayıtlı');
  });

  it('never returns raw Supabase messages', async () => {
    stubAuthClient({ signUpError: { message: 'secret internal detail xyz', code: 'something_new', status: 500 } });
    const res = await post(VALID);
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain('xyz');
  });

  it('maps rate limits to 429', async () => {
    stubAuthClient({ signUpError: { message: 'email rate limit exceeded', code: 'over_email_send_rate_limit', status: 429 } });
    expect((await post(VALID)).status).toBe(429);
  });

  it('a filled honeypot looks successful but does not sign up', async () => {
    const calls = stubAuthClient();
    const res = await post({ ...VALID, website: 'http://spam.example' });
    expect(res.status).toBe(200);
    expect(calls.signUp).toHaveLength(0);
  });

  it('rejects a non-JSON body', async () => {
    const res = await signupPOST(new Request('http://localhost:3000/api/auth/signup', { method: 'POST', body: 'x' }));
    expect(res.status).toBe(400);
  });
});

describe('safeNextPath', () => {
  it('allows only same-site paths', () => {
    expect(safeNextPath('/auth/reset')).toBe('/auth/reset');
    expect(safeNextPath('//evil.example')).toBe('/');
    expect(safeNextPath('https://evil.example')).toBe('/');
    expect(safeNextPath('/\\evil.example')).toBe('/');
    expect(safeNextPath(null, '/x')).toBe('/x');
  });
});

describe('captchaToken pass-through (BOT-01 hook)', () => {
  it('forwards a captcha token to signUp, and none when absent', async () => {
    const calls = stubAuthClient();
    await post({ ...VALID, captchaToken: 'tok-123' });
    await post(VALID);
    expect((calls.signUp[0]!.options as { captchaToken?: string }).captchaToken).toBe('tok-123');
    expect((calls.signUp[1]!.options as { captchaToken?: string }).captchaToken).toBeUndefined();
  });
});
