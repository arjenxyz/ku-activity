import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import {
  ARJENHUB_FLOW_COOKIE,
  ArjenHubError,
  type ArjenHubFailure,
  arjenHubConfig,
  callbackUrl,
  decodeFlow,
  exchangeAndFetchUser,
  flowExpired,
  statesMatch,
} from '@/lib/auth/arjenhub';
import { homePathForRole, isAppRole } from '@/lib/auth/roles';
import { getAppBaseUrl } from '@/lib/app-url';
import { createAdminClient } from '@/utils/supabase/admin';
import { createClient } from '@/utils/supabase/server';
import { logServerError } from '@/lib/safe-api-error';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

function failure(reason: ArjenHubFailure, status = 400) {
  return NextResponse.json({ error: reason }, { status, headers: NO_STORE });
}

/**
 * /auth/arjenhub sayfası `?code&state` ile dönünce buraya POST eder.
 * 1) state'i httpOnly çerezdekiyle karşılaştırır (CSRF), 2) kodu PKCE verifier (+ varsa secret)
 * ile tokena çevirir, 3) ArjenHub'ın doğruladığı e-postayı mevcut ve onaylı bir Buluşuruz
 * hesabıyla eşleştirir, 4) o hesaba Supabase oturumu açar (çerezleri SSR istemcisi yazar).
 */
export async function POST(request: Request) {
  const config = arjenHubConfig();
  if (!config) return failure('disabled', 404);

  const jar = await cookies();
  const flow = decodeFlow(jar.get(ARJENHUB_FLOW_COOKIE)?.value);
  // Çerez tek kullanımlıktır: sonuç ne olursa olsun silinir.
  jar.delete(ARJENHUB_FLOW_COOKIE);

  const body = (await request.json().catch(() => null)) as { code?: unknown; state?: unknown } | null;
  const code = typeof body?.code === 'string' ? body.code.trim() : '';
  const state = typeof body?.state === 'string' ? body.state.trim() : '';
  if (!flow || !code || !state || !statesMatch(flow.state, state)) return failure('state');
  if (flowExpired(flow)) return failure('expired');

  const origin = getAppBaseUrl() || new URL(request.url).origin;

  try {
    const user = await exchangeAndFetchUser(config, {
      code,
      verifier: flow.verifier,
      redirectUri: callbackUrl(origin),
    });
    if (!user.emailVerified) return failure('unverified', 403);

    const admin = createAdminClient();
    const { data: profile } = await admin
      .from('profiles')
      // `*`: approval_status yalnızca hesap onayı olan sürümde var; yoksa sorgu yine çalışsın.
      .select('*')
      .ilike('email', user.email)
      .maybeSingle();
    if (!profile) return failure('no-account', 404);

    // profiles.email düzenlenebilir; asıl kimlik Supabase Auth'taki onaylı e-postadır.
    const { data: authData } = await admin.auth.admin.getUserById(profile.id);
    const authUser = authData?.user;
    if (!authUser?.email || authUser.email.toLowerCase() !== user.email || !authUser.email_confirmed_at) {
      return failure('no-account', 404);
    }
    const approval = (profile as { approval_status?: string | null }).approval_status;
    if (approval === 'pending' && !profile.is_active) return failure('pending', 403);
    if (!profile.is_active || !isAppRole(profile.role)) return failure('inactive', 403);

    // Şifresiz oturum: magic link token'ı sunucuda üretip hemen doğruluyoruz (e-posta gönderilmez).
    const { data: link, error: linkError } = await admin.auth.admin.generateLink({
      type: 'magiclink',
      email: authUser.email,
    });
    const tokenHash = link?.properties?.hashed_token;
    if (linkError || !tokenHash) throw new ArjenHubError('session', linkError?.message);

    const supabase = await createClient();
    const { error: otpError } = await supabase.auth.verifyOtp({ type: 'magiclink', token_hash: tokenHash });
    if (otpError) throw new ArjenHubError('session', otpError.message);

    // Yönetici: oturum AAL1 açılır, /login sayfası TOTP adımını kendisi gösterir.
    const next = profile.role === 'admin' ? '/login' : flow.next !== '/' ? flow.next : homePathForRole(profile.role);
    return NextResponse.json({ ok: true, role: profile.role, next }, { headers: NO_STORE });
  } catch (err) {
    if (err instanceof ArjenHubError) {
      logServerError('auth:arjenhub', err.reason);
      return failure(err.reason, err.reason === 'session' ? 500 : 502);
    }
    logServerError('auth:arjenhub', err instanceof Error ? err.message : 'unknown');
    return failure('session', 500);
  }
}
