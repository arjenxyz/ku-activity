import { NextResponse } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { createClient } from '@/utils/supabase/server';
import { safeNextPath } from '@/lib/auth/signup';
import { logServerError } from '@/lib/safe-api-error';

export const dynamic = 'force-dynamic';

const OTP_TYPES: EmailOtpType[] = ['signup', 'invite', 'magiclink', 'recovery', 'email_change', 'email'];

/**
 * E-posta bağlantılarının dönüş adresi.
 * - `?code=` (PKCE): oturum koduyla değiştirilir.
 * - `?token_hash=&type=`: şablon bu biçimi kullanırsa doğrudan doğrulanır (başka cihazda da çalışır).
 * Başarıda `next` (yalnızca site içi yol) veya şifre sıfırlamada `/auth/reset` açılır.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const tokenHash = url.searchParams.get('token_hash');
  const typeParam = url.searchParams.get('type');
  const type = OTP_TYPES.find((item) => item === typeParam) ?? null;
  const isRecovery = type === 'recovery';
  const next = safeNextPath(url.searchParams.get('next'), isRecovery ? '/auth/reset' : '/');
  const toLogin = (reason: string) => NextResponse.redirect(new URL(`/login?auth=${reason}`, url.origin));

  // Supabase hata ile geri yönlendirdiyse (süresi dolmuş bağlantı vb.)
  if (url.searchParams.get('error') || url.searchParams.get('error_code')) return toLogin('link');
  if (!code && !(tokenHash && type)) return toLogin('link');

  try {
    const supabase = await createClient();
    const { error } = code
      ? await supabase.auth.exchangeCodeForSession(code)
      : await supabase.auth.verifyOtp({ token_hash: tokenHash!, type: type! });
    if (error) {
      // PKCE kodu yalnızca kaydın başladığı tarayıcıda çözülür. E-posta yine de doğrulanmış
      // olabilir; kullanıcı giriş sayfasına yönlenir ve oradan giriş yapar.
      logServerError('auth:callback', { code: (error as { code?: string }).code ?? null });
      return toLogin(next === '/auth/reset' ? 'reset-link' : 'confirmed');
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('registration_status')
        .eq('id', user.id)
        .maybeSingle();
      if (profileError || !profile) {
        logServerError('auth:callback:approval', { code: profileError?.code ?? 'profile_missing' });
        return toLogin('approval-status');
      }
      if (profile.registration_status === 'pending') {
        return NextResponse.redirect(new URL('/kayit-onay-bekleniyor', url.origin));
      }
    }
  } catch (err) {
    logServerError('auth:callback', err instanceof Error ? err.message : 'unknown');
    return toLogin('link');
  }

  return NextResponse.redirect(new URL(next, url.origin));
}
