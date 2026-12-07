/** BOT-01: kayıt rotasındaki bot kontrolleri (jeton, hız, geçici e-posta, IP hız sınırı). */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as signupPOST } from '@/app/api/auth/signup/route';
import { createAdminClient } from '@/utils/supabase/admin';
import { stubAuthClient, VALID } from '../auth-signup/helpers';

function post(body: unknown, headers: Record<string, string> = {}) {
  return signupPOST(
    new Request('http://localhost:3000/api/auth/signup', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
    }),
  );
}

/** Service role stub: öğrenci no ön kontrolü boş, `rate_limit_hit` verilen değeri döner. */
function stubAdmin(limitHit: boolean) {
  const rpcCalls: Array<{ name: string; args: Record<string, unknown> }> = [];
  vi.mocked(createAdminClient).mockImplementation((() => ({
    from: () => {
      const q = { select: () => q, eq: () => q, limit: async () => ({ data: [], error: null }) };
      return q;
    },
    rpc: async (name: string, args: Record<string, unknown>) => {
      rpcCalls.push({ name, args });
      return { data: limitHit, error: null };
    },
  })) as unknown as typeof createAdminClient);
  return rpcCalls;
}

beforeEach(() => {
  stubAdmin(false);
});

describe('POST /api/auth/signup bot checks', () => {
  it('without a site key works as before (no token needed)', async () => {
    vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', '');
    const calls = stubAuthClient();
    expect((await post(VALID)).status).toBe(200);
    expect(calls.signUp[0]!.options).not.toHaveProperty('captchaToken', expect.any(String));
  });

  it('with a site key rejects a scripted POST without a token before Supabase', async () => {
    vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', '1x00000000000000000000AA');
    const calls = stubAuthClient();
    const res = await post(VALID);
    expect(res.status).toBe(400);
    expect(calls.signUp).toHaveLength(0);
  });

  it('with a site key forwards the token to Supabase Auth', async () => {
    vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', '1x00000000000000000000AA');
    const calls = stubAuthClient();
    expect((await post({ ...VALID, captchaToken: 'XXXX.DUMMY.TOKEN.XXXX' })).status).toBe(200);
    expect((calls.signUp[0]!.options as { captchaToken?: string }).captchaToken).toBe('XXXX.DUMMY.TOKEN.XXXX');
  });

  it('maps a Supabase captcha failure to a clear 400', async () => {
    const calls = stubAuthClient({ signUpError: { message: 'captcha protection: request disallowed (invalid-input-response)', code: 'captcha_failed', status: 400 } });
    const res = await post({ ...VALID, captchaToken: 'bad' });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/Bot doğrulaması/);
    expect(calls.signUp).toHaveLength(1);
  });

  it('rejects a form filled in under 3 seconds with a generic error', async () => {
    const calls = stubAuthClient();
    const res = await post({ ...VALID, startedAt: Date.now() - 500 });
    expect(res.status).toBe(400);
    expect((await res.json()).field).toBeUndefined();
    expect(calls.signUp).toHaveLength(0);
    expect((await post({ ...VALID, startedAt: Date.now() - 8000 })).status).toBe(200);
  });

  it('answers a filled honeypot like a success without calling Supabase', async () => {
    const calls = stubAuthClient();
    const res = await post({ ...VALID, website: 'http://spam.example' });
    expect(res.status).toBe(200);
    expect(calls.signUp).toHaveLength(0);
  });

  it('rejects disposable e-mail domains unless an allow-list is set', async () => {
    const calls = stubAuthClient();
    const res = await post({ ...VALID, email: 'bot@mailinator.com' });
    expect(res.status).toBe(400);
    expect((await res.json()).field).toBe('email');
    expect(calls.signUp).toHaveLength(0);
    vi.stubEnv('ALLOWED_EMAIL_DOMAINS', 'mailinator.com');
    expect((await post({ ...VALID, email: 'bot@mailinator.com' })).status).toBe(200);
  });

  it('limits sign-ups per hashed IP and never sends the raw IP', async () => {
    vi.stubEnv('IP_HASH_SALT', 'test-salt');
    const rpcCalls = stubAdmin(false);
    stubAuthClient();
    expect((await post(VALID, { 'x-forwarded-for': '203.0.113.50' })).status).toBe(200);
    expect(rpcCalls).toHaveLength(1);
    expect(rpcCalls[0]!.name).toBe('rate_limit_hit');
    expect(rpcCalls[0]!.args).toMatchObject({ p_window_seconds: 3600, p_max: 5 });
    expect(String(rpcCalls[0]!.args.p_key)).toMatch(/^signup:ip:[0-9a-f]{32}$/);
    expect(JSON.stringify(rpcCalls)).not.toContain('203.0.113.50');

    stubAdmin(true);
    const calls = stubAuthClient();
    const res = await post(VALID, { 'x-forwarded-for': '203.0.113.50' });
    expect(res.status).toBe(429);
    expect(calls.signUp).toHaveLength(0);
  });
});
