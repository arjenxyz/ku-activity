import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * "ArjenHub ile giriş" (OAuth2 + PKCE, ArjenHub-Sign).
 *
 * ArjenHub kişisel bir SSO'dur: yalnızca ArjenHub sahibinin hesabı onay verebilir. Bu yüzden
 * burada yeni hesap açılmaz; ArjenHub'ın döndürdüğü e-posta, bu sitede zaten var olan ve
 * ARJENHUB_ALLOWED_EMAILS listesinde bulunan bir profile eşleşirse oturum açılır.
 *
 * Ortam değişkenleri:
 *   NEXT_PUBLIC_ARJENHUB_SSO_URL    https://<arjenhub-proje>.supabase.co/functions/v1/sso
 *   NEXT_PUBLIC_ARJENHUB_CLIENT_ID  ArjenHub uygulamasında Websites altında oluşturulan Client ID
 *   ARJENHUB_CLIENT_SECRET          (opsiyonel) gizli istemci ise; yalnızca sunucuda kalır
 *   ARJENHUB_ALLOWED_EMAILS         virgülle tam e-posta adresleri; boşsa özellik kapalıdır
 */

export const ARJENHUB_COOKIE = 'bz_arjenhub_oauth';
export const ARJENHUB_CALLBACK_PATH = '/auth/arjenhub';
export const ARJENHUB_SCOPES = ['profile.name', 'profile.email'] as const;
/** Giriş akışının (TOTP + uygulamada onay) tamamlanması için süre. */
export const ARJENHUB_FLOW_TTL_SECONDS = 10 * 60;

export type ArjenHubConfig = {
  ssoBase: string;
  clientId: string;
  clientSecret: string | null;
};

export function normalizeSsoBase(raw: string | undefined | null): string | null {
  const value = (raw ?? '').trim().replace(/\/+$/, '');
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/.test(url.hostname))) {
      return null;
    }
    return url.toString().replace(/\/+$/, '');
  } catch {
    return null;
  }
}

/** Tarayıcıda da okunabilen kısım: düğmeyi göstermek için yeterli mi? */
export function arjenHubPublicConfig(env: NodeJS.ProcessEnv = process.env) {
  const ssoBase = normalizeSsoBase(env.NEXT_PUBLIC_ARJENHUB_SSO_URL);
  const clientId = (env.NEXT_PUBLIC_ARJENHUB_CLIENT_ID ?? '').trim();
  if (!ssoBase || !clientId) return null;
  return { ssoBase, clientId };
}

export function parseAllowedEmails(env: NodeJS.ProcessEnv = process.env): string[] {
  return (env.ARJENHUB_ALLOWED_EMAILS ?? '')
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter((item) => /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(item));
}

/** Sunucu tarafı yapılandırma; eksikse özellik kapalıdır (rotalar 404 döner). */
export function arjenHubConfig(env: NodeJS.ProcessEnv = process.env): ArjenHubConfig | null {
  const pub = arjenHubPublicConfig(env);
  if (!pub) return null;
  if (parseAllowedEmails(env).length === 0) return null;
  const secret = (env.ARJENHUB_CLIENT_SECRET ?? '').trim();
  return { ...pub, clientSecret: secret || null };
}

export function isAllowedArjenHubEmail(email: string | null | undefined, env: NodeJS.ProcessEnv = process.env) {
  const value = (email ?? '').trim().toLowerCase();
  if (!value) return false;
  return parseAllowedEmails(env).includes(value);
}

function b64url(buf: Buffer) {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** RFC 7636: 43–128 karakterlik doğrulayıcı ve S256 meydan okuması. */
export function createPkcePair() {
  const verifier = b64url(randomBytes(48)); // 64 karakter
  const challenge = b64url(createHash('sha256').update(verifier).digest());
  return { verifier, challenge };
}

export function pkceChallengeFor(verifier: string) {
  return b64url(createHash('sha256').update(verifier).digest());
}

export function createState() {
  return b64url(randomBytes(24));
}

export type FlowCookie = { state: string; verifier: string; next: string; at: number };

export function encodeFlowCookie(flow: FlowCookie): string {
  return b64url(Buffer.from(JSON.stringify(flow), 'utf8'));
}

export function decodeFlowCookie(raw: string | undefined | null, now = Date.now()): FlowCookie | null {
  if (!raw) return null;
  try {
    const padded = raw.replace(/-/g, '+').replace(/_/g, '/');
    const parsed = JSON.parse(Buffer.from(padded, 'base64').toString('utf8')) as Partial<FlowCookie>;
    if (
      typeof parsed.state !== 'string' ||
      typeof parsed.verifier !== 'string' ||
      typeof parsed.next !== 'string' ||
      typeof parsed.at !== 'number'
    ) {
      return null;
    }
    if (now - parsed.at > ARJENHUB_FLOW_TTL_SECONDS * 1000) return null;
    return parsed as FlowCookie;
  } catch {
    return null;
  }
}

export function statesMatch(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && left.length > 0 && timingSafeEqual(left, right);
}

export function buildAuthorizeUrl(params: {
  config: Pick<ArjenHubConfig, 'ssoBase' | 'clientId'>;
  redirectUri: string;
  state: string;
  codeChallenge: string;
}) {
  const url = new URL(`${params.config.ssoBase}/authorize`);
  url.searchParams.set('client_id', params.config.clientId);
  url.searchParams.set('redirect_uri', params.redirectUri);
  url.searchParams.set('state', params.state);
  url.searchParams.set('scope', ARJENHUB_SCOPES.join(' '));
  url.searchParams.set('code_challenge', params.codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  return url.toString();
}

export type ArjenHubUser = { email: string; name: string | null };

/** Yetki kodunu sunucuda erişim jetonuyla değiştirir ve kullanıcı bilgisini okur. */
export async function exchangeArjenHubCode(
  config: ArjenHubConfig,
  code: string,
  codeVerifier: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ArjenHubUser> {
  const body: Record<string, string> = { clientId: config.clientId, code, codeVerifier };
  if (config.clientSecret) body.clientSecret = config.clientSecret;

  const tokenRes = await fetchImpl(`${config.ssoBase}/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  const token = (await tokenRes.json().catch(() => null)) as { access_token?: string } | null;
  if (!tokenRes.ok || !token?.access_token) throw new Error('ARJENHUB_TOKEN');

  const meRes = await fetchImpl(`${config.ssoBase}/userinfo`, {
    headers: { Authorization: `Bearer ${token.access_token}` },
    cache: 'no-store',
  });
  const me = (await meRes.json().catch(() => null)) as
    | { email?: string; name?: string; email_verified?: boolean }
    | null;
  if (!meRes.ok || !me?.email) throw new Error('ARJENHUB_USERINFO');
  // ARJENSAN: SSO'nun yeni sürümü Supabase Auth e-postasını ve onay durumunu döndürür.
  // Açıkça doğrulanmamış denen e-postayla giriş yok. (Eski sürüm alanı göndermez; izin listesi korur.)
  if (me.email_verified === false) throw new Error('ARJENHUB_EMAIL_UNVERIFIED');

  return { email: me.email.trim().toLowerCase(), name: me.name?.trim() || null };
}
