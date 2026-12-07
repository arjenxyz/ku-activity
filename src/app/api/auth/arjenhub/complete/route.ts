import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createAdminClient } from '@/utils/supabase/admin';
import { createClient } from '@/utils/supabase/server';
import { logServerError } from '@/lib/safe-api-error';
import {
  ARJENHUB_COOKIE,
  arjenHubConfig,
  decodeFlowCookie,
  exchangeArjenHubCode,
  isAllowedArjenHubEmail,
  statesMatch,
} from '@/lib/auth/arjenhub';

export const dynamic = 'force-dynamic';

type Reason = 'arjenhub-state' | 'arjenhub-failed' | 'arjenhub-account';

function fail(reason: Reason, status: number) {
  const res = NextResponse.json({ error: reason, redirect: `/login?auth=${reason}` }, { status });
  res.cookies.delete(ARJENHUB_COOKIE);
  return res;
}

/**
 * ArjenHub-Sign onayından sonra /auth/arjenhub sayfası buraya `code` ve `state` gönderir.
 * Sunucu: state'i çerezle karşılaştırır, kodu PKCE (+ varsa client secret) ile jetona çevirir,
 * /userinfo e-postasını izin listesi ve mevcut, aktif bir profille eşler, sonra Supabase
 * oturumunu bu tarayıcıda açar. Yeni hesap açılmaz.
 */
export async function POST(request: Request) {
  const config = arjenHubConfig();
  if (!config) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const body = (await request.json().catch(() => null)) as { code?: unknown; state?: unknown } | null;
  const code = typeof body?.code === 'string' ? body.code.trim() : '';
  const state = typeof body?.state === 'string' ? body.state.trim() : '';

  const jar = await cookies();
  const flow = decodeFlowCookie(jar.get(ARJENHUB_COOKIE)?.value);
  if (!code || !state || !flow || !statesMatch(flow.state, state)) return fail('arjenhub-state', 400);

  let email: string;
  try {
    ({ email } = await exchangeArjenHubCode(config, code, flow.verifier));
  } catch (err) {
    logServerError('auth:arjenhub', err instanceof Error ? err.message : 'exchange');
    return fail('arjenhub-failed', 502);
  }

  // Hesap var mı, hangi e-posta, sızdırılmaz: hepsi aynı yanıt.
  if (!isAllowedArjenHubEmail(email)) return fail('arjenhub-account', 403);

  try {
    const admin = createAdminClient();
    const { data: profile } = await admin
      .from('profiles')
      .select('id, is_active')
      // Exact match, case-insensitive: escape LIKE wildcards (`_` is common in addresses).
      .ilike('email', email.replace(/[\\%_]/g, (ch) => `\\${ch}`))
      .maybeSingle();
    if (!profile || !profile.is_active) return fail('arjenhub-account', 403);

    const { data: link, error: linkError } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
    const tokenHash = link?.properties?.hashed_token;
    if (linkError || !tokenHash || link?.user?.id !== profile.id) return fail('arjenhub-account', 403);

    const supabase = await createClient();
    const { error: otpError } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'magiclink' });
    if (otpError) {
      logServerError('auth:arjenhub', { code: (otpError as { code?: string }).code ?? null });
      return fail('arjenhub-failed', 502);
    }

    const res = NextResponse.json({ ok: true, redirect: flow.next });
    res.cookies.delete(ARJENHUB_COOKIE);
    return res;
  } catch (err) {
    logServerError('auth:arjenhub', err instanceof Error ? err.message : 'session');
    return fail('arjenhub-failed', 500);
  }
}
