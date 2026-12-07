import { NextResponse } from 'next/server';
import {
  ARJENHUB_FLOW_COOKIE,
  ARJENHUB_FLOW_MAX_AGE_SECONDS,
  arjenHubConfig,
  authorizeUrl,
  callbackUrl,
  encodeFlow,
  pkceChallenge,
  randomUrlToken,
} from '@/lib/auth/arjenhub';
import { safeNextPath } from '@/lib/auth/signup';
import { getAppBaseUrl } from '@/lib/app-url';

export const dynamic = 'force-dynamic';

/**
 * "ArjenHub ile giriş" düğmesinin hedefi. state + PKCE verifier httpOnly çerezde kalır
 * (tarayıcı JS'i göremez), kullanıcı ArjenHub-Sign kapısına yönlenir.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = getAppBaseUrl() || url.origin;
  const config = arjenHubConfig();
  if (!config) {
    return NextResponse.redirect(new URL('/login?auth=arjenhub-disabled', origin));
  }

  const state = randomUrlToken(16);
  const verifier = randomUrlToken(32);
  const next = safeNextPath(url.searchParams.get('next'), '/');

  const response = NextResponse.redirect(
    authorizeUrl(config, {
      redirectUri: callbackUrl(origin),
      state,
      codeChallenge: pkceChallenge(verifier),
    }),
  );
  response.cookies.set(ARJENHUB_FLOW_COOKIE, encodeFlow({ state, verifier, next, startedAt: Date.now() }), {
    httpOnly: true,
    secure: origin.startsWith('https://'),
    sameSite: 'lax',
    path: '/',
    maxAge: ARJENHUB_FLOW_MAX_AGE_SECONDS,
  });
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
