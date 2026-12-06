import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { createAdminClient } from '@/utils/supabase/admin';
import { logServerError } from '@/lib/safe-api-error';
import {
  allowedEmailDomains,
  appOrigin,
  signupMetadata,
  validateSignup,
  type SignupInput,
} from '@/lib/auth/signup';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

type L = 'tr' | 'en';
const pick = (locale: L, tr: string, en: string) => (locale === 'tr' ? tr : en);

/**
 * Aynı yanıt hem yeni kayıtta hem de e-posta zaten kayıtlıyken döner: e-posta adresinin
 * sistemde olup olmadığı dışarıdan anlaşılmaz.
 */
function checkInbox(locale: L) {
  return NextResponse.json(
    {
      ok: true,
      message: pick(
        locale,
        'E-postanı kontrol et. Hesabını doğrulama bağlantısıyla etkinleştirebilirsin.',
        'Check your e-mail. Use the confirmation link to activate your account.',
      ),
    },
    { headers: NO_STORE },
  );
}

function fail(status: number, error: string, field?: string) {
  return NextResponse.json(field ? { error, field } : { error }, { status, headers: NO_STORE });
}

function studentNoTaken(locale: L) {
  return fail(409, pick(locale, 'Bu öğrenci numarası zaten kayıtlı', 'This student number is already registered'), 'studentNo');
}

/**
 * Öğrenci numarası ön kontrolü (yalnızca bu kontrol için service role). Anonim kullanıcılar
 * `profiles` okuyamaz. Service role anahtarı yoksa ön kontrol atlanır; benzersizlik kısıtı yine
 * de korur (aşağıda aynı mesaja eşlenir).
 */
async function studentNoExists(studentNo: string): Promise<boolean> {
  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return false;
  }
  const { data, error } = await admin.from('profiles').select('id').eq('student_no', studentNo).limit(1);
  if (error) {
    logServerError('signup:student_no', { code: error.code });
    return false;
  }
  return (data?.length ?? 0) > 0;
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as (SignupInput & { website?: unknown; captchaToken?: unknown }) | null;
  if (!body || typeof body !== 'object') return fail(400, 'Geçersiz istek gövdesi');
  const locale: L = body.locale === 'en' ? 'en' : 'tr';

  // Bal küpü: insanlar bu gizli alanı görmez; dolduran bota başarı gibi görünen yanıt verilir.
  if (typeof body.website === 'string' && body.website.trim() !== '') return checkInbox(locale);

  const validated = validateSignup(body, { allowedDomains: allowedEmailDomains() });
  if (!validated.ok) return fail(400, validated.error, validated.field);
  const data = validated.data;

  if (await studentNoExists(data.studentNo)) return studentNoTaken(locale);

  let supabase;
  try {
    supabase = await createClient();
  } catch (err) {
    logServerError('signup:config', err instanceof Error ? err.message : 'client');
    return fail(500, pick(locale, 'Kayıt şu an yapılamıyor. Biraz sonra tekrar dene.', 'Sign-up is unavailable right now. Try again shortly.'));
  }

  const { error } = await supabase.auth.signUp({
    email: data.email,
    password: data.password,
    options: {
      data: signupMetadata(data),
      emailRedirectTo: `${appOrigin(request)}/auth/callback`,
      // BOT-01 (Cloudflare Turnstile) fills this; Supabase checks it when CAPTCHA is enabled.
      captchaToken: typeof body.captchaToken === 'string' && body.captchaToken ? body.captchaToken : undefined,
    },
  });

  if (!error) return checkInbox(locale);

  const code = (error as { code?: string }).code ?? '';
  const status = (error as { status?: number }).status ?? 0;
  const message = error.message ?? '';

  if (code === 'user_already_exists' || code === 'email_exists' || /already registered/i.test(message)) {
    return checkInbox(locale);
  }
  // handle_new_user tetikleyicisindeki unique ihlali (öğrenci no) GoTrue'dan bu şekilde döner.
  if (/database error saving new user/i.test(message)) {
    return studentNoTaken(locale);
  }
  if (code === 'weak_password') {
    return fail(400, pick(locale, 'Şifre çok zayıf. Daha uzun bir şifre seç.', 'Password is too weak. Choose a longer one.'), 'password');
  }
  if (code === 'email_address_invalid' || code === 'validation_failed') {
    return fail(400, pick(locale, 'Geçerli bir e-posta adresi gir.', 'Enter a valid e-mail address.'), 'email');
  }
  if (code === 'signup_disabled' || code === 'email_provider_disabled') {
    return fail(403, pick(locale, 'Yeni kayıtlar şu an kapalı.', 'New sign-ups are currently closed.'));
  }
  if (code === 'captcha_failed') {
    return fail(400, pick(locale, 'Bot doğrulaması başarısız. Sayfayı yenileyip tekrar dene.', 'Bot check failed. Reload the page and try again.'));
  }
  if (status === 429 || /rate limit/i.test(code) || /rate limit/i.test(message)) {
    return fail(429, pick(locale, 'Çok fazla deneme yapıldı. Biraz bekleyip tekrar dene.', 'Too many attempts. Wait a moment and try again.'));
  }
  logServerError('signup', { code, status });
  return fail(500, pick(locale, 'Kayıt tamamlanamadı. Lütfen tekrar dene.', 'Sign-up failed. Please try again.'));
}
