import { NextResponse } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { createClient } from '@/utils/supabase/server';
import { safeNextPath } from '@/lib/auth/signup';
import { logServerError } from '@/lib/safe-api-error';
import { confirmResultUrl, statusFromAuthError, type ConfirmStatus } from '@/lib/auth/confirm-result';

export const dynamic = 'force-dynamic';

const OTP_TYPES: EmailOtpType[] = ['signup', 'invite', 'magiclink', 'recovery', 'email_change', 'email'];

/**
 * E-posta bağlantılarının dönüş adresi.
 * - `?code=` (PKCE): oturum koduyla değiştirilir.
 * - `?token_hash=&type=`: şablon bu biçimi kullanırsa doğrudan doğrulanır (başka cihazda da çalışır).
 *
 * Şifre sıfırlama (`type=recovery` ya da `next=/auth/reset`) başarıda `/auth/reset`, hatada giriş
 * sayfasına gider. Kayıt doğrulama ve diğer bağlantılar her durumda `/auth/confirmed` sonuç
 * sayfasına gider: kullanıcı doğrulamanın başarılı mı, reddedildi mi olduğunu ve nedenini görür.
 * Açıkça verilen `next` (site içi yol) başarıda korunur.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const tokenHash = url.searchParams.get('token_hash');
  const typeParam = url.searchParams.get('type');
  const type = OTP_TYPES.find((item) => item === typeParam) ?? null;
  const rawNext = url.searchParams.get('next');
  const explicitNext = rawNext ? safeNextPath(rawNext, '') : '';
  const isRecovery = type === 'recovery' || explicitNext === '/auth/reset';

  const toLogin = (reason: string) => NextResponse.redirect(new URL(`/login?auth=${reason}`, url.origin));
  const toResult = (status: ConfirmStatus) => NextResponse.redirect(confirmResultUrl(url.origin, status));
  const fail = (status: ConfirmStatus) => (isRecovery ? toLogin(status === 'verified' ? 'reset-link' : 'link') : toResult(status));

  // Supabase hata ile geri yönlendirdiyse (süresi dolmuş / kullanılmış bağlantı vb.)
  const errorCode = url.searchParams.get('error_code');
  if (url.searchParams.get('error') || errorCode) {
    return fail(statusFromAuthError(errorCode, url.searchParams.get('error_description')));
  }
  // Parametre yoksa (ör. hata `#` parçasında geldiyse) sonuç sayfası parçayı tarayıcıda okur;
  // tarayıcı yönlendirmede `#` parçasını korur.
  if (!code && !(tokenHash && type)) return fail('invalid');

  try {
    const supabase = await createClient();
    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) {
        // PKCE kodu yalnızca kaydın başladığı tarayıcıda çözülür. Supabase kodu üretmeden önce
        // e-postayı doğrulamıştır: hesap doğrulandı, yalnızca bu tarayıcıda oturum açılmadı.
        logServerError('auth:callback', { code: (error as { code?: string }).code ?? null });
        return fail('verified');
      }
    } else {
      const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash!, type: type! });
      if (error) {
        const errCode = (error as { code?: string }).code ?? null;
        logServerError('auth:callback', { code: errCode });
        return fail(statusFromAuthError(errCode, error.message));
      }
    }
  } catch (err) {
    logServerError('auth:callback', err instanceof Error ? err.message : 'unknown');
    return fail('error');
  }

  if (!isRecovery) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('approval_status')
        .eq('id', user.id)
        .maybeSingle();
      if (profile?.approval_status === 'pending') {
        return NextResponse.redirect(new URL('/hesap-onayi', url.origin));
      }
    }
  }

  if (isRecovery) return NextResponse.redirect(new URL('/auth/reset', url.origin));
  if (explicitNext) return NextResponse.redirect(new URL(explicitNext, url.origin));
  return toResult('success');
}
