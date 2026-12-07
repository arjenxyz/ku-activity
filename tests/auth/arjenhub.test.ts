import { describe, expect, it } from 'vitest';
import {
  arjenHubConfig,
  authorizeUrl,
  callbackUrl,
  decodeFlow,
  encodeFlow,
  exchangeAndFetchUser,
  flowExpired,
  isOwnGateRequest,
  pkceChallenge,
  statesMatch,
} from '@/lib/auth/arjenhub';

const config = { ssoUrl: 'https://x.supabase.co/functions/v1/sso', clientId: 'ah_test', clientSecret: null };

describe('ArjenHub ile giriş', () => {
  it('RFC 7636 örnek verisiyle S256 PKCE üretir', () => {
    expect(pkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    );
  });

  it('yapılandırma yoksa ya da http ise kapalıdır', () => {
    expect(arjenHubConfig({} as NodeJS.ProcessEnv)).toBeNull();
    expect(
      arjenHubConfig({ NEXT_PUBLIC_ARJENHUB_SSO_URL: 'http://evil.test/sso', NEXT_PUBLIC_ARJENHUB_CLIENT_ID: 'a' } as unknown as NodeJS.ProcessEnv),
    ).toBeNull();
    expect(
      arjenHubConfig({ NEXT_PUBLIC_ARJENHUB_SSO_URL: 'https://x.test/sso/', NEXT_PUBLIC_ARJENHUB_CLIENT_ID: 'a' } as unknown as NodeJS.ProcessEnv)?.ssoUrl,
    ).toBe('https://x.test/sso');
  });

  it('authorize adresi PKCE ve kapsamları taşır', () => {
    const url = new URL(authorizeUrl(config, { redirectUri: callbackUrl('https://app.test/'), state: 's', codeChallenge: 'c' }));
    expect(url.pathname).toBe('/functions/v1/sso/authorize');
    expect(url.searchParams.get('redirect_uri')).toBe('https://app.test/auth/arjenhub');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('scope')).toBe('profile.name profile.email');
  });

  it('akış çerezi gidip gelir, bozuksa reddedilir, 10 dk sonra dolar', () => {
    const flow = { state: 'a', verifier: 'b', next: '/', startedAt: 1_000 };
    expect(decodeFlow(encodeFlow(flow))).toEqual(flow);
    expect(decodeFlow('bozuk')).toBeNull();
    expect(flowExpired(flow, 1_000 + 9 * 60_000)).toBe(false);
    expect(flowExpired(flow, 1_000 + 11 * 60_000)).toBe(true);
    expect(statesMatch('abc', 'abc')).toBe(true);
    expect(statesMatch('abc', 'abd')).toBe(false);
    expect(statesMatch('abc', 'ab')).toBe(false);
  });

  it('yalnızca kendi istemcimizin kapısını çizer', () => {
    const own = new URLSearchParams({
      arjenhub_gate: '1', client_id: 'ah_test', redirect_uri: 'https://app.test/auth/arjenhub',
      state: 's', code_challenge: 'c', code_challenge_method: 'S256',
    });
    const expected = { clientId: 'ah_test', redirectUri: 'https://app.test/auth/arjenhub' };
    expect(isOwnGateRequest(own, expected)).toBe(true);
    const evil = new URLSearchParams(own);
    evil.set('redirect_uri', 'https://evil.test/');
    expect(isOwnGateRequest(evil, expected)).toBe(false);
    const other = new URLSearchParams(own);
    other.set('client_id', 'ah_evil');
    expect(isOwnGateRequest(other, expected)).toBe(false);
  });

  it('kodu tokena çevirir ve doğrulanmış e-postayı döndürür', async () => {
    const calls: string[] = [];
    const fakeFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push(url);
      if (url.endsWith('/token')) {
        const body = JSON.parse(String(init?.body));
        expect(body).toMatchObject({ clientId: 'ah_test', code: 'kod', codeVerifier: 'v' });
        expect(body.clientSecret).toBeUndefined();
        return new Response(JSON.stringify({ access_token: 'tok' }), { status: 200 });
      }
      expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer tok');
      return new Response(JSON.stringify({ sub: 'u1', email: 'Ali@Ornek.com', email_verified: true, name: 'Ali' }), { status: 200 });
    }) as typeof fetch;
    const user = await exchangeAndFetchUser(config, { code: 'kod', verifier: 'v', redirectUri: 'r' }, fakeFetch);
    expect(user).toEqual({ sub: 'u1', email: 'ali@ornek.com', emailVerified: true, name: 'Ali' });
    expect(calls).toHaveLength(2);
  });

  it('email_verified gelmezse doğrulanmamış sayar', async () => {
    const fakeFetch = (async (input: RequestInfo | URL) =>
      String(input).endsWith('/token')
        ? new Response(JSON.stringify({ access_token: 'tok' }))
        : new Response(JSON.stringify({ email: 'a@b.co' }))) as typeof fetch;
    const user = await exchangeAndFetchUser(config, { code: 'k', verifier: 'v', redirectUri: 'r' }, fakeFetch);
    expect(user.emailVerified).toBe(false);
  });

  it('token hatasında ArjenHubError(token) fırlatır', async () => {
    const fakeFetch = (async () => new Response(JSON.stringify({ error: 'x' }), { status: 401 })) as typeof fetch;
    await expect(exchangeAndFetchUser(config, { code: 'k', verifier: 'v', redirectUri: 'r' }, fakeFetch)).rejects.toMatchObject({ reason: 'token' });
  });
});
