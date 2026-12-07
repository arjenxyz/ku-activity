/**
 * "ArjenHub ile giriş" için tarayıcıda da kullanılabilen sabitler ve kontroller.
 * Sunucu tarafı akış: src/lib/auth/arjenhub.ts
 */

export const ARJENHUB_CALLBACK_PATH = '/auth/arjenhub';
export const ARJENHUB_SCOPES = ['profile.name', 'profile.email'] as const;

/** Giriş düğmesi yalnızca iki genel değişken de doluysa görünür. */
export function arjenHubPublicConfig(): { ssoUrl: string; clientId: string } | null {
  const ssoUrl = (process.env.NEXT_PUBLIC_ARJENHUB_SSO_URL ?? '').trim().replace(/\/+$/, '');
  const clientId = (process.env.NEXT_PUBLIC_ARJENHUB_CLIENT_ID ?? '').trim();
  return ssoUrl && clientId ? { ssoUrl, clientId } : null;
}

/** Hash ile gelen kapı parametreleri bizim istemcimize ve dönüş adresimize mi ait? */
export function isOwnGateRequest(
  hashParams: URLSearchParams,
  expected: { clientId: string; redirectUri: string },
): boolean {
  return (
    hashParams.get('arjenhub_gate') === '1' &&
    hashParams.get('client_id') === expected.clientId &&
    hashParams.get('redirect_uri') === expected.redirectUri &&
    hashParams.get('code_challenge_method') === 'S256' &&
    Boolean(hashParams.get('code_challenge')) &&
    Boolean(hashParams.get('state'))
  );
}
