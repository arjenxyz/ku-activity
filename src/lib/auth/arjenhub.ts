import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * "ArjenHub ile giriş" (ArjenHub-Sign, OAuth 2.0 authorization code + PKCE).
 *
 * Ortam değişkenleri (hepsi boşsa özellik tamamen kapalıdır, düğme görünmez):
 *   NEXT_PUBLIC_ARJENHUB_SSO_URL   https://<arjenhub-proje>.supabase.co/functions/v1/sso
 *   NEXT_PUBLIC_ARJENHUB_CLIENT_ID ArjenHub uygulamasında Websites ekranında oluşan Client ID (ah_…)
 *   ARJENHUB_CLIENT_SECRET         Yalnızca istemci "confidential" kayıtlıysa. Tarayıcıya hiç gitmez.
 *
 * Akış:
 *   /login düğmesi → GET /api/auth/arjenhub/start (state + PKCE verifier httpOnly çereze)
 *   → ArjenHub /authorize → /auth/arjenhub (kapı burada çizilir, kod + onay + paylaşım)
 *   → /auth/arjenhub?code&state → POST /api/auth/arjenhub/callback
 *   → token + userinfo → e-postası doğrulanmış mevcut Buluşuruz hesabına Supabase oturumu.
 *
 * ArjenHub ile yeni hesap açılmaz: kayıt formu (öğrenci no, KVKK onayı) atlanmasın diye
 * yalnızca daha önce kayıt olmuş, e-postası onaylı ve aktif hesaplar bağlanır. Yönetici rolü
 * yine TOTP (AAL2) adımından geçer; ArjenHub girişi MFA'yı atlatmaz.
 */

import { ARJENHUB_CALLBACK_PATH, ARJENHUB_SCOPES } from '@/lib/auth/arjenhub-shared';

export { ARJENHUB_CALLBACK_PATH, ARJENHUB_SCOPES, isOwnGateRequest } from '@/lib/auth/arjenhub-shared';
export const ARJENHUB_FLOW_COOKIE = 'bz_ah_flow';
/** Kapıdaki istek 5 dk geçerli; kod girişi ve telefondan onay için biraz pay bırakıyoruz. */
export const ARJENHUB_FLOW_MAX_AGE_SECONDS = 10 * 60;

export type ArjenHubConfig = {
  ssoUrl: string;
  clientId: string;
  clientSecret: string | null;
};

export function arjenHubConfig(env: NodeJS.ProcessEnv = process.env): ArjenHubConfig | null {
  const ssoUrl = (env.NEXT_PUBLIC_ARJENHUB_SSO_URL ?? '').trim().replace(/\/+$/, '');
  const clientId = (env.NEXT_PUBLIC_ARJENHUB_CLIENT_ID ?? '').trim();
  if (!ssoUrl || !clientId) return null;
  try {
    const url = new URL(ssoUrl);
    // Yerel geliştirme dışında yalnızca https kabul edilir.
    if (url.protocol !== 'https:' && url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') return null;
  } catch {
    return null;
  }
  const secret = (env.ARJENHUB_CLIENT_SECRET ?? '').trim();
  return { ssoUrl, clientId, clientSecret: secret || null };
}

function base64Url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function randomUrlToken(bytes = 32): string {
  return base64Url(randomBytes(bytes));
}

/** RFC 7636 S256: BASE64URL(SHA256(verifier)). */
export function pkceChallenge(verifier: string): string {
  return base64Url(createHash('sha256').update(verifier).digest());
}

export type ArjenHubFlow = { state: string; verifier: string; next: string; startedAt: number };

export function encodeFlow(flow: ArjenHubFlow): string {
  return Buffer.from(JSON.stringify(flow), 'utf8').toString('base64url');
}

export function decodeFlow(raw: string | undefined | null): ArjenHubFlow | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as Partial<ArjenHubFlow>;
    if (
      typeof value.state !== 'string' ||
      typeof value.verifier !== 'string' ||
      typeof value.next !== 'string' ||
      typeof value.startedAt !== 'number'
    ) {
      return null;
    }
    return value as ArjenHubFlow;
  } catch {
    return null;
  }
}

export function statesMatch(expected: string, received: string): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function flowExpired(flow: ArjenHubFlow, now = Date.now()): boolean {
  return now - flow.startedAt > ARJENHUB_FLOW_MAX_AGE_SECONDS * 1000;
}

export function callbackUrl(origin: string): string {
  return `${origin.replace(/\/+$/, '')}${ARJENHUB_CALLBACK_PATH}`;
}

export function authorizeUrl(
  config: ArjenHubConfig,
  params: { redirectUri: string; state: string; codeChallenge: string },
): string {
  const url = new URL(`${config.ssoUrl}/authorize`);
  url.searchParams.set('client_id', config.clientId);
  url.searchParams.set('redirect_uri', params.redirectUri);
  url.searchParams.set('state', params.state);
  url.searchParams.set('scope', ARJENHUB_SCOPES.join(' '));
  url.searchParams.set('code_challenge', params.codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  return url.toString();
}

export type ArjenHubUser = {
  sub: string | null;
  email: string;
  emailVerified: boolean;
  name: string | null;
};

export class ArjenHubError extends Error {
  constructor(public readonly reason: ArjenHubFailure, message?: string) {
    super(message ?? reason);
  }
}

/** Kullanıcıya /login?auth=arjenhub-<reason> olarak dönen kısa nedenler. */
export type ArjenHubFailure =
  | 'disabled'
  | 'state'
  | 'expired'
  | 'token'
  | 'userinfo'
  | 'unverified'
  | 'no-account'
  | 'inactive'
  | 'pending'
  | 'session';

/** Kodu tokena çevirip kullanıcı bilgisini alır (sunucu tarafı; secret tarayıcıya çıkmaz). */
export async function exchangeAndFetchUser(
  config: ArjenHubConfig,
  input: { code: string; verifier: string; redirectUri: string },
  fetchImpl: typeof fetch = fetch,
): Promise<ArjenHubUser> {
  const tokenRes = await fetchImpl(`${config.ssoUrl}/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      clientId: config.clientId,
      ...(config.clientSecret ? { clientSecret: config.clientSecret } : {}),
      code: input.code,
      codeVerifier: input.verifier,
      redirectUri: input.redirectUri,
    }),
    cache: 'no-store',
  });
  const token = (await tokenRes.json().catch(() => null)) as { access_token?: string } | null;
  if (!tokenRes.ok || !token?.access_token) throw new ArjenHubError('token');

  const meRes = await fetchImpl(`${config.ssoUrl}/userinfo`, {
    headers: { Authorization: `Bearer ${token.access_token}` },
    cache: 'no-store',
  });
  const me = (await meRes.json().catch(() => null)) as Record<string, unknown> | null;
  if (!meRes.ok || !me) throw new ArjenHubError('userinfo');

  const email = typeof me.email === 'string' ? me.email.trim().toLowerCase() : '';
  if (!email) throw new ArjenHubError('userinfo');
  // Eski SSO sürümü email_verified döndürmez: o durumda giriş reddedilir (güvenli varsayılan).
  const emailVerified = me.email_verified === true;
  return {
    sub: typeof me.sub === 'string' ? me.sub : null,
    email,
    emailVerified,
    name: typeof me.name === 'string' ? me.name : null,
  };
}
