/** BOT-01: Turnstile sunucu doğrulaması, bal küpü, doldurma süresi, IP özeti, geçici e-posta listesi. */
import { describe, expect, it, vi } from 'vitest';
import { cleanToken, TURNSTILE_VERIFY_URL, verifyTurnstile } from '@/lib/bot/turnstile';
import { filledTooFast, honeypotTripped, MIN_FILL_MS } from '@/lib/bot/honeypot';
import { clientIp, hashIp, ipRateKey, rateLimited, RATE_RULES } from '@/lib/bot/rate-limit';
import { DISPOSABLE_EMAIL_DOMAINS, isDisposableEmail } from '@/lib/bot/disposable-domains';
import { createAdminClient } from '@/utils/supabase/admin';

const asEnv = (vars: Record<string, string>) => vars as unknown as NodeJS.ProcessEnv;

const SECRET_ENV = asEnv({ TURNSTILE_SECRET_KEY: 'test-secret' });

function fakeFetch(response: { status?: number; body?: unknown } | Error) {
  return vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => {
    if (response instanceof Error) throw response;
    return new Response(JSON.stringify(response.body ?? {}), { status: response.status ?? 200 });
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

describe('verifyTurnstile', () => {
  it('is skipped (passes) when no secret is configured', async () => {
    const fetchImpl = fakeFetch({ body: { success: false } });
    expect(await verifyTurnstile('', { env: asEnv({}), fetchImpl })).toEqual({ ok: true, skipped: true });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('rejects a missing token without calling Cloudflare', async () => {
    const fetchImpl = fakeFetch({ body: { success: true } });
    expect(await verifyTurnstile(undefined, { env: SECRET_ENV, fetchImpl })).toEqual({ ok: false, reason: 'missing' });
    expect(await verifyTurnstile('x'.repeat(3000), { env: SECRET_ENV, fetchImpl })).toEqual({ ok: false, reason: 'missing' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('accepts a token Cloudflare confirms and sends secret, token and IP', async () => {
    const fetchImpl = fakeFetch({ body: { success: true } });
    expect(await verifyTurnstile('tok', { env: SECRET_ENV, fetchImpl, remoteIp: '203.0.113.9' })).toEqual({ ok: true });
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(TURNSTILE_VERIFY_URL);
    const sent = init.body as URLSearchParams;
    expect(sent.get('secret')).toBe('test-secret');
    expect(sent.get('response')).toBe('tok');
    expect(sent.get('remoteip')).toBe('203.0.113.9');
  });

  it('rejects a token Cloudflare refuses', async () => {
    const fetchImpl = fakeFetch({ body: { success: false, 'error-codes': ['invalid-input-response'] } });
    expect(await verifyTurnstile('bad', { env: SECRET_ENV, fetchImpl })).toEqual({ ok: false, reason: 'invalid' });
  });

  it('lets the request through, flagged degraded, on timeout, network error or 5xx', async () => {
    const hanging = vi.fn(
      (_url: string | URL | Request, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    ) as unknown as typeof fetch;
    expect(await verifyTurnstile('tok', { env: SECRET_ENV, fetchImpl: hanging, timeoutMs: 20 })).toEqual({ ok: true, degraded: true });
    expect(await verifyTurnstile('tok', { env: SECRET_ENV, fetchImpl: fakeFetch(new Error('ECONNRESET')) })).toEqual({ ok: true, degraded: true });
    expect(await verifyTurnstile('tok', { env: SECRET_ENV, fetchImpl: fakeFetch({ status: 503 }) })).toEqual({ ok: true, degraded: true });
  });

  it('cleanToken trims and refuses non-strings', () => {
    expect(cleanToken('  abc ')).toBe('abc');
    expect(cleanToken(42)).toBeNull();
    expect(cleanToken('')).toBeNull();
  });
});

describe('honeypot and fill time', () => {
  it('trips only on a filled hidden field', () => {
    expect(honeypotTripped('https://spam.example')).toBe(true);
    expect(honeypotTripped('')).toBe(false);
    expect(honeypotTripped('   ')).toBe(false);
    expect(honeypotTripped(undefined)).toBe(false);
  });

  it('rejects forms sent under 3 seconds, ignores missing or implausible stamps', () => {
    const now = 1_000_000_000;
    expect(filledTooFast(now - 500, now)).toBe(true);
    expect(filledTooFast(now - (MIN_FILL_MS - 1), now)).toBe(true);
    expect(filledTooFast(now - MIN_FILL_MS, now)).toBe(false);
    expect(filledTooFast(undefined, now)).toBe(false);
    expect(filledTooFast('123', now)).toBe(false);
    expect(filledTooFast(now + 10_000, now)).toBe(false); // clock skew
    expect(filledTooFast(now - 2 * 24 * 3600 * 1000, now)).toBe(false);
  });
});

describe('IP hashing and rate keys', () => {
  const env = asEnv({ IP_HASH_SALT: 'salt-a' });

  it('reads the first forwarded address', () => {
    expect(clientIp(new Headers({ 'x-forwarded-for': '198.51.100.7, 10.0.0.1' }))).toBe('198.51.100.7');
    expect(clientIp(new Headers({ 'x-real-ip': '198.51.100.8' }))).toBe('198.51.100.8');
    expect(clientIp(new Headers())).toBeNull();
  });

  it('never contains the raw IP, is stable, and depends on the salt', () => {
    const a = hashIp('198.51.100.7', env)!;
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(a).not.toContain('198');
    expect(hashIp('198.51.100.7', env)).toBe(a);
    expect(hashIp('198.51.100.7', asEnv({ IP_HASH_SALT: 'salt-b' }))).not.toBe(a);
    expect(hashIp('198.51.100.8', env)).not.toBe(a);
  });

  it('falls back to a salt derived from the service role key, or skips without one', () => {
    expect(hashIp('198.51.100.7', asEnv({ SUPABASE_SERVICE_ROLE_KEY: 'srk' }))).toMatch(/^[0-9a-f]{32}$/);
    expect(hashIp('198.51.100.7', asEnv({}))).toBeNull();
  });

  it('builds a per-rule key', () => {
    const key = ipRateKey(RATE_RULES.signup, new Headers({ 'x-forwarded-for': '198.51.100.7' }), env);
    expect(key).toMatch(/^signup:ip:[0-9a-f]{32}$/);
    expect(ipRateKey(RATE_RULES.signup, new Headers(), env)).toBeNull();
  });
});

describe('rateLimited', () => {
  function stubRpc(result: { data?: unknown; error?: { code: string } | null }) {
    const calls: unknown[] = [];
    vi.mocked(createAdminClient).mockImplementation((() => ({
      rpc: async (name: string, args: unknown) => {
        calls.push({ name, args });
        return { data: result.data ?? null, error: result.error ?? null };
      },
    })) as unknown as typeof createAdminClient);
    return calls;
  }

  it('blocks when rate_limit_hit returns true and passes the rule', async () => {
    const calls = stubRpc({ data: true });
    expect(await rateLimited('signup:ip:abc', RATE_RULES.signup)).toBe(true);
    expect(calls).toEqual([{ name: 'rate_limit_hit', args: { p_key: 'signup:ip:abc', p_window_seconds: 3600, p_max: 5 } }]);
  });

  it('allows when under the limit, without a key, or when the function is missing', async () => {
    stubRpc({ data: false });
    expect(await rateLimited('k', RATE_RULES.signup)).toBe(false);
    expect(await rateLimited(null, RATE_RULES.signup)).toBe(false);
    stubRpc({ error: { code: 'PGRST202' } });
    expect(await rateLimited('k', RATE_RULES.signup)).toBe(false);
  });

  it('fails open when the service role client is unavailable', async () => {
    vi.mocked(createAdminClient).mockImplementation(() => {
      throw new Error('no service role');
    });
    expect(await rateLimited('k', RATE_RULES.signup)).toBe(false);
  });
});

describe('disposable e-mail domains', () => {
  it('has 50 lower-case entries without duplicates', () => {
    expect(DISPOSABLE_EMAIL_DOMAINS).toHaveLength(50);
    expect(new Set(DISPOSABLE_EMAIL_DOMAINS).size).toBe(50);
    for (const domain of DISPOSABLE_EMAIL_DOMAINS) expect(domain).toBe(domain.toLowerCase());
  });

  it('matches listed domains and their subdomains only', () => {
    expect(isDisposableEmail('bot@mailinator.com')).toBe(true);
    expect(isDisposableEmail('Bot@YOPMAIL.com ')).toBe(true);
    expect(isDisposableEmail('bot@x.guerrillamail.com')).toBe(true);
    expect(isDisposableEmail('ayse@gmail.com')).toBe(false);
    expect(isDisposableEmail('ayse@notmailinator.com')).toBe(false);
    expect(isDisposableEmail('no-at-sign')).toBe(false);
  });
});
