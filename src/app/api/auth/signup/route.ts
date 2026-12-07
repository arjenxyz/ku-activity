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
import { cleanToken, turnstileSiteKey } from '@/lib/bot/turnstile';
import { filledTooFast, honeypotTripped } from '@/lib/bot/honeypot';
import { isDisposableEmail } from '@/lib/bot/disposable-domains';
import { ipRateKey, rateLimited, RATE_RULES } from '@/lib/bot/rate-limit';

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
        'E-postanı kontrol et ve 1. adımda adresini doğrula. Sonra yönetici onayı için 2. adıma geçeceksin.',
        'Check your e-mail and complete step 1 by confirming your address. Then continue to step 2 for admin approval.'
      ),
    },
    { headers: NO_STORE },
  );
}

function fail(status: number, error: string, field?: string) {
  return NextResponse.json(field ? { error, field } : { error }, { status, headers: NO_STORE });
}

function captchaFailed(locale: L) {
  return fail(400, pick(locale, 'Bot doğrulaması başarısız. Sayfayı yenileyip tekrar dene.', 'Bot check failed. Reload the page and try again.'));
}

function tooMany(locale: L) {
  return fail(429, pick(locale, 'Çok fazla deneme yapıldı. Biraz bekleyip tekrar dene.', 'Too many attempts. Wait a moment and try again.'));
}

/** Betik şüphesinde (çok hızlı doldurma) ayrıntı vermeyen genel hata. */
function genericFailure(locale: L) {
  return fail(400, pick(locale, 'Kayıt tamamlanamadı. Lütfen tekrar dene.', 'Sign-up failed. Please try again.'));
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
  const body = (await request.json().catch(() => null)) as
    | (SignupInput & { website?: unknown; captchaToken?: unknown; startedAt?: unknown })
    | null;
  if (!body || typeof body !== 'object') return fail(400, 'Geçersiz istek gövdesi');
  const locale: L = body.locale === 'en' ? 'en' : 'tr';

  // Bal küpü: insanlar bu gizli alanı görmez; dolduran bota başarı gibi görünen yanıt verilir.
  if (honeypotTripped(body.website)) return checkInbox(locale);

  // BOT-01: betik hızında doldurma ve eksik bot jetonu.
  if (filledTooFast(body.startedAt)) return genericFailure(locale);
  const captchaToken = cleanToken(body.captchaToken);
  // Site anahtarı tanımlıysa jetonsuz istek Supabase'e hiç gitmez. Jetonu Supabase Auth doğrular
  // (tek kullanımlık olduğu için burada ayrıca doğrulanmaz).
  if (turnstileSiteKey() && !captchaToken) return captchaFailed(locale);

  const allowedDomains = allowedEmailDomains();
  const validated = validateSignup(body, { allowedDomains });
  if (!validated.ok) return fail(400, validated.error, validated.field);
  const data = validated.data;

  // Geçici e-posta servisleri: izin listesi (ALLOWED_EMAIL_DOMAINS) tanımlıysa o kural geçerlidir.
  if (allowedDomains.length === 0 && isDisposableEmail(data.email)) {
    return fail(
      400,
      pick(locale, 'Geçici e-posta adresleriyle kayıt olunamaz. Kalıcı bir adres kullan.', "Disposable e-mail addresses can't be used. Use a permanent address."),
      'email',
    );
  }

  // BOT-01: IP özeti başına saatte 5 kayıt denemesi. Yalnızca kuralları geçen denemeler sayılır.
  if (await rateLimited(ipRateKey(RATE_RULES.signup, request.headers), RATE_RULES.signup)) return tooMany(locale);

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
      // BOT-01: Supabase Auth checks this when CAPTCHA protection is enabled in the dashboard.
      captchaToken: captchaToken ?? undefined,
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
  if (code === 'captcha_failed' || /captcha/i.test(message)) return captchaFailed(locale);
  if (status === 429 || /rate limit/i.test(code) || /rate limit/i.test(message)) return tooMany(locale);
  logServerError('signup', { code, status });
  return fail(500, pick(locale, 'Kayıt tamamlanamadı. Lütfen tekrar dene.', 'Sign-up failed. Please try again.'));
}
