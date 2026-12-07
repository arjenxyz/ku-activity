import { afterEach, describe, expect, it, vi } from 'vitest';
import { jsonRequest } from '../helpers';
import { setRequestCookies } from '../helpers/cookies';
import {
  ARJENHUB_COOKIE,
  arjenHubConfig,
  buildAuthorizeUrl,
  createPkcePair,
  decodeFlowCookie,
  encodeFlowCookie,
  exchangeArjenHubCode,
  isAllowedArjenHubEmail,
  normalizeSsoBase,
  pkceChallengeFor,
  statesMatch,
} from '@/lib/auth/arjenhub';

const SSO = 'https://sso.example.test/functions/v1/sso';
const ENV = {
  NEXT_PUBLIC_ARJENHUB_SSO_URL: SSO,
  NEXT_PUBLIC_ARJENHUB_CLIENT_ID: 'test-client',
  ARJENHUB_ALLOWED_EMAILS: 'Owner@Example.test, not-an-email',
};

function stubEnv(env: Record<string, string> = ENV) {
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ArjenHub helpers', () => {
  it('builds an RFC 7636 S256 pair', () => {
    const { verifier, challenge } = createPkcePair();
    expect(verifier.length).toBeGreaterThanOrEqual(43);
    expect(verifier.length).toBeLessThanOrEqual(128);
    expect(verifier).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(challenge).toBe(pkceChallengeFor(verifier));
    // RFC 7636 Appendix B test vector
    expect(pkceChallengeFor('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    );
  });

  it('accepts only https (or loopback http) SSO bases', () => {
    expect(normalizeSsoBase(`${SSO}/`)).toBe(SSO);
    expect(normalizeSsoBase('http://evil.example/sso')).toBeNull();
    expect(normalizeSsoBase('http://127.0.0.1:54321/functions/v1/sso')).toBe('http://127.0.0.1:54321/functions/v1/sso');
    expect(normalizeSsoBase('javascript:alert(1)')).toBeNull();
  });

  it('is off without an allowlist', () => {
    expect(arjenHubConfig({ ...ENV, ARJENHUB_ALLOWED_EMAILS: '' } as unknown as NodeJS.ProcessEnv)).toBeNull();
    expect(arjenHubConfig(ENV as unknown as NodeJS.ProcessEnv)).toMatchObject({ clientId: 'test-client', clientSecret: null });
  });

  it('matches allowlisted emails exactly, case-insensitive', () => {
    const env = ENV as unknown as NodeJS.ProcessEnv;
    expect(isAllowedArjenHubEmail('owner@example.test', env)).toBe(true);
    expect(isAllowedArjenHubEmail('OWNER@example.test ', env)).toBe(true);
    expect(isAllowedArjenHubEmail('other@example.test', env)).toBe(false);
    expect(isAllowedArjenHubEmail('', env)).toBe(false);
  });

  it('round-trips the flow cookie and expires it', () => {
    const flow = { state: 's', verifier: 'v', next: '/login', at: 1_000 };
    const raw = encodeFlowCookie(flow);
    expect(decodeFlowCookie(raw, 2_000)).toEqual(flow);
    expect(decodeFlowCookie(raw, 1_000 + 11 * 60 * 1000)).toBeNull();
    expect(decodeFlowCookie('garbage')).toBeNull();
  });

  it('compares states safely', () => {
    expect(statesMatch('abc', 'abc')).toBe(true);
    expect(statesMatch('abc', 'abd')).toBe(false);
    expect(statesMatch('abc', 'abcd')).toBe(false);
    expect(statesMatch('', '')).toBe(false);
  });

  it('builds the authorize URL with PKCE', () => {
    const url = new URL(
      buildAuthorizeUrl({
        config: { ssoBase: SSO, clientId: 'c1' },
        redirectUri: 'https://site.test/auth/arjenhub',
        state: 'st',
        codeChallenge: 'ch',
      }),
    );
    expect(url.origin + url.pathname).toBe(`${SSO}/authorize`);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: 'c1',
      redirect_uri: 'https://site.test/auth/arjenhub',
      state: 'st',
      scope: 'profile.name profile.email',
      code_challenge: 'ch',
      code_challenge_method: 'S256',
    });
  });

  it('exchanges the code and reads userinfo', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const fake = (async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      if (url.endsWith('/token')) return Response.json({ access_token: 'tok' });
      return Response.json({ email: ' Owner@Example.test ', name: 'Arjen' });
    }) as unknown as typeof fetch;
    const user = await exchangeArjenHubCode(
      { ssoBase: SSO, clientId: 'c1', clientSecret: 'sec' },
      'code1',
      'ver1',
      fake,
    );
    expect(user).toEqual({ email: 'owner@example.test', name: 'Arjen' });
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ clientId: 'c1', code: 'code1', codeVerifier: 'ver1', clientSecret: 'sec' });
    expect((calls[1].init?.headers as Record<string, string>).Authorization).toBe('Bearer tok');
  });

  it('fails closed on a token error', async () => {
    const fake = (async () => Response.json({ error: 'Invalid' }, { status: 401 })) as unknown as typeof fetch;
    await expect(exchangeArjenHubCode({ ssoBase: SSO, clientId: 'c1', clientSecret: null }, 'c', 'v', fake)).rejects.toThrow(
      'ARJENHUB_TOKEN',
    );
  });
});

describe('ArjenHub routes', () => {
  it('start: redirects to the gate and stores state + verifier in an httpOnly cookie', async () => {
    stubEnv();
    const { GET } = await import('@/app/api/auth/arjenhub/start/route');
    const res = await GET(new Request('http://localhost:3000/api/auth/arjenhub/start'));
    expect(res.status).toBe(307);
    const location = new URL(res.headers.get('location')!);
    expect(location.origin + location.pathname).toBe(`${SSO}/authorize`);
    expect(location.searchParams.get('redirect_uri')).toBe('http://localhost:3000/auth/arjenhub');
    const cookie = res.headers.get('set-cookie') ?? '';
    expect(cookie).toContain(`${ARJENHUB_COOKIE}=`);
    expect(cookie.toLowerCase()).toContain('httponly');
    const flow = decodeFlowCookie(decodeURIComponent(cookie.split(';')[0].split('=').slice(1).join('=')));
    expect(flow?.state).toBe(location.searchParams.get('state'));
    expect(pkceChallengeFor(flow!.verifier)).toBe(location.searchParams.get('code_challenge'));
  });

  it('complete: rejects a state that does not match the cookie', async () => {
    stubEnv();
    setRequestCookies({ [ARJENHUB_COOKIE]: encodeFlowCookie({ state: 'good', verifier: 'v', next: '/login', at: Date.now() }) });
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const { POST } = await import('@/app/api/auth/arjenhub/complete/route');
    const res = await POST(jsonRequest('/api/auth/arjenhub/complete', 'POST', { code: 'c', state: 'evil' }));
    expect(res.status).toBe(400);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('complete: refuses an ArjenHub email outside the allowlist without touching the database', async () => {
    stubEnv();
    setRequestCookies({ [ARJENHUB_COOKIE]: encodeFlowCookie({ state: 'st', verifier: 'v', next: '/login', at: Date.now() }) });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        String(url).endsWith('/token') ? Response.json({ access_token: 't' }) : Response.json({ email: 'someone@else.test' }),
      ),
    );
    const { POST } = await import('@/app/api/auth/arjenhub/complete/route');
    const res = await POST(jsonRequest('/api/auth/arjenhub/complete', 'POST', { code: 'c', state: 'st' }));
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ redirect: '/login?auth=arjenhub-account' });
  });
});
