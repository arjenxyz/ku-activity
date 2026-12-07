import { NextResponse } from 'next/server';
import { getAppBaseUrl } from '@/lib/app-url';
import { safeNextPath } from '@/lib/auth/signup';
import {
  ARJENHUB_CALLBACK_PATH,
  ARJENHUB_COOKIE,
  ARJENHUB_FLOW_TTL_SECONDS,
  arjenHubConfig,
  buildAuthorizeUrl,
  createPkcePair,
  createState,
  encodeFlowCookie,
} from '@/lib/auth/arjenhub';

export const dynamic = 'force-dynamic';

/**
 * "ArjenHub ile giriş" düğmesinin hedefi. state + PKCE doğrulayıcısını httpOnly çerezde saklar
 * (tarayıcı JS'i göremez) ve ArjenHub-Sign yetkilendirme sayfasına yönlendirir.
 */
export async function GET(request: Request) {
  const config = arjenHubConfig();
  if (!config) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const url = new URL(request.url);
  const origin = getAppBaseUrl() || url.origin;
  const next = safeNextPath(url.searchParams.get('next'), '/login');
  const state = createState();
  const { verifier, challenge } = createPkcePair();

  const response = NextResponse.redirect(
    buildAuthorizeUrl({
      config,
      redirectUri: `${origin}${ARJENHUB_CALLBACK_PATH}`,
      state,
      codeChallenge: challenge,
    }),
  );
  response.cookies.set(ARJENHUB_COOKIE, encodeFlowCookie({ state, verifier, next, at: Date.now() }), {
    httpOnly: true,
    secure: origin.startsWith('https://'),
    sameSite: 'lax',
    path: '/',
    maxAge: ARJENHUB_FLOW_TTL_SECONDS,
  });
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
