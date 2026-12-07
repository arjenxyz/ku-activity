'use client';

import Link from 'next/link';

import { FormEvent, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { FiInfo, FiX } from 'react-icons/fi';
import { BrandMark } from '@/components/brand/BrandMark';
import { APP_NAME, APP_TAGLINE } from '@/lib/brand';
import { createClient } from '@/utils/supabase/client';
import { homePathForRole, isAppRole, type AppRole } from '@/lib/auth/roles';
import { DEMO_ACCOUNTS } from '@/lib/demo/accounts';
import { inputClass, labelClass, linkButtonClass, primaryButtonClass } from '@/components/auth/authStyles';
import { btnSecondary, cardClass } from '@/components/ui/styles';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import { classOptions, DEPARTMENT_CHOICES, OTHER_DEPARTMENT } from '@/lib/faculty';
import { FormSelect } from '@/components/auth/FormSelect';
import { toErrorLocale, userErrorMessage } from '@/lib/i18n/error-messages';
import { useLocale } from '@/lib/i18n/LocaleProvider';
import { PhoneField, type PhoneValue } from '@/components/auth/PhoneField';
import { PasswordField } from '@/components/auth/PasswordField';
import { checkPhone, DEFAULT_PHONE_COUNTRY, phoneProblemText } from '@/lib/phone';
import { emailProblem, nameProblem, normalizeStudentNo, STUDENT_NO_MAX, studentNoProblem, tidyName } from '@/lib/auth/field-checks';
import { signupPasswordProblem } from '@/lib/auth/signup';
import { assuranceLevel, mfaStepFor } from '@/lib/auth/mfa';
import { MfaStep } from '@/components/auth/MfaStep';
import { captchaBlocker, useTurnstile } from '@/components/ui/Turnstile';
import { ArjenHubSignInButton, ARJENHUB_UI_ENABLED, AuthDivider } from '@/components/auth/ArjenHubSignInButton';

type FieldKey = 'firstName' | 'lastName' | 'studentNo' | 'phone' | 'email' | 'password' | 'confirm' | 'kvkkConsent' | 'termsAccepted';
const FIELD_KEYS: FieldKey[] = ['firstName', 'lastName', 'studentNo', 'phone', 'email', 'password', 'confirm', 'kvkkConsent', 'termsAccepted'];
const RESEND_COOLDOWN_SECONDS = 60;

function FieldError({ id, message }: { id: string; message?: string | null }) {
  if (!message) return null;
  return <p id={id} className="mt-1 text-xs text-red-600" role="alert">{message}</p>;
}

type Panel = 'login' | 'register' | 'check-email' | 'mfa';

type Captcha = ReturnType<typeof useTurnstile>;

// Demo login UI is shown only when the build sets NEXT_PUBLIC_DEMO_MODE=true;
// the server also requires DEMO_MODE=true and the DEMO_*_EMAIL/PASSWORD accounts.
const DEMO_UI_ENABLED = process.env.NEXT_PUBLIC_DEMO_MODE === 'true';

export default function LoginPage() {
  const router = useRouter();
  const [panel, setPanel] = useState<Panel>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [studentNo, setStudentNo] = useState('');
  const [phone, setPhone] = useState<PhoneValue>({ country: DEFAULT_PHONE_COUNTRY, national: '' });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const { locale: siteLocale } = useLocale();
  const lang = toErrorLocale(siteLocale);
  const [department, setDepartment] = useState('');
  const [otherDepartment, setOtherDepartment] = useState('');
  const [classYear, setClassYear] = useState('');
  const [confirm, setConfirm] = useState('');
  const [kvkkConsent, setKvkkConsent] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [website, setWebsite] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [showSignupResend, setShowSignupResend] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [forgotSent, setForgotSent] = useState(false);
  const [mfaMode, setMfaMode] = useState<'verify' | 'enroll'>('verify');
  const [mfaRole, setMfaRole] = useState<AppRole | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [stepsOpen, setStepsOpen] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  // BOT-01: Cloudflare Turnstile. Site anahtarı yoksa görünmez ve jeton boş gider (eski davranış).
  // Supabase Auth'ta CAPTCHA açıkken her giriş, kayıt, sıfırlama ve yeniden gönderim jeton ister.
  const captcha = useTurnstile('auth', lang);
  const forgotCaptcha = useTurnstile('reset', lang);
  const [registerStartedAt, setRegisterStartedAt] = useState<number | null>(null);

  /** Jeton hazırsa döner (anahtarsızken undefined); hazır değilse uyarır ve false döner. */
  function takeCaptcha(c: Captcha): string | undefined | false {
    const blocked = captchaBlocker(c, lang);
    if (blocked) {
      setError(blocked);
      return false;
    }
    return c.token;
  }

  useBodyScrollLock(forgotOpen || demoOpen);
  useEffect(() => {
    setMounted(true);
    const params = new URLSearchParams(window.location.search);
    if (params.get('panel') === 'register') {
      setPanel('register');
      setRegisterStartedAt(Date.now());
    }
    const auth = params.get('auth');
    if (auth === 'confirmed') setNotice('E-postan doğrulandıysa şimdi giriş yapabilirsin.');
    else if (auth === 'reset-link') setError('Şifre bağlantısı bu tarayıcıda açılamadı. Bağlantıyı istediğin tarayıcıda aç ya da yeni bağlantı iste.');
    else if (auth === 'link') setError('Bağlantının süresi dolmuş veya daha önce kullanılmış. Yeni bir bağlantı iste.');
    else if (auth === 'arjenhub-account') setError('Bu ArjenHub hesabı bu sitede bir hesaba bağlı değil. E-posta ve şifrenle giriş yap.');
    else if (auth === 'arjenhub-state') setError('ArjenHub giriş isteğinin süresi doldu. Tekrar dene.');
    else if (auth === 'arjenhub-failed') setError('ArjenHub ile giriş tamamlanamadı. Biraz sonra tekrar dene.');
    if (auth?.startsWith('arjenhub-')) window.history.replaceState({}, '', '/login');
  }, []);

  // An admin with a password-only (AAL1) session lands here from the middleware: finish the TOTP step.
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user || !active) return;
        const { data: profile } = await supabase.from('profiles').select('role, is_active').eq('id', user.id).maybeSingle();
        if (!active || !profile?.is_active || !isAppRole(profile.role)) return;
        const step = mfaStepFor(profile.role, await assuranceLevel(supabase));
        if (step === 'none' || !active) return;
        setMfaRole(profile.role);
        setMfaMode(step);
        setPanel('mfa');
      } catch {
        // Supabase yapılandırılmamış: normal giriş ekranı.
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = window.setTimeout(() => setResendIn((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendIn]);

  useEffect(() => {
    if (!demoOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDemoOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [demoOpen]);

  function openPanel(next: Panel) {
    setPanel(next);
    if (next === 'register') setRegisterStartedAt(Date.now());
    setError(null);
    setNotice(null);
    setShowSignupResend(false);
    setConfirm('');
    setPassword('');
    setKvkkConsent(false);
    setTermsAccepted(false);
    setFirstName('');
    setLastName('');
    setPhone({ country: DEFAULT_PHONE_COUNTRY, national: '' });
    setFieldErrors({});
    setDepartment('');
    setOtherDepartment('');
    setClassYear('');
    setStudentNo('');
  }

  function openForgot() {
    setForgotOpen(true);
    setForgotSent(false);
    setError(null);
  }

  function closeForgot() {
    setForgotOpen(false);
    setStepsOpen(false);
    setForgotSent(false);
    setError(null);
  }

  useEffect(() => {
    if (!forgotOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (stepsOpen) {
        setStepsOpen(false);
        return;
      }
      closeForgot();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [forgotOpen, stepsOpen]);

  async function enterDemo(role: AppRole) {
    const response = await fetch('/api/demo/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role }),
    });
    const payload = (await response.json().catch(() => null)) as { role?: string; error?: string } | null;
    if (!response.ok || !isAppRole(payload?.role)) {
      setError(response.status === 404 ? 'Demo girişi kapalı' : payload?.error ?? 'Demo girişi başarısız');
      return false;
    }
    router.replace(homePathForRole(payload.role));
    router.refresh();
    return true;
  }

  async function onLogin(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const captchaToken = takeCaptcha(captcha);
    if (captchaToken === false) return;
    setLoading(true);
    try {
      const supabase = createClient();
      const { error: signError } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
        options: { captchaToken },
      });
      captcha.reset();
      if (signError) {
        setError(userErrorMessage(signError));
        return;
      }
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setError('Oturum açılamadı');
        return;
      }
      const { data: profile } = await supabase
        .from('profiles')
        .select('role, is_active')
        .eq('id', user.id)
        .maybeSingle();
      if (!profile?.is_active || !isAppRole(profile.role)) {
        setError('Profil bulunamadı veya pasif');
        await supabase.auth.signOut();
        return;
      }
      const step = mfaStepFor(profile.role, await assuranceLevel(supabase));
      if (step !== 'none') {
        setPassword('');
        setMfaRole(profile.role);
        setMfaMode(step);
        setPanel('mfa');
        return;
      }
      router.replace(homePathForRole(profile.role));
      router.refresh();
    } catch (err) {
      setError(userErrorMessage(err, 'Giriş başarısız'));
    } finally {
      setLoading(false);
    }
  }

  function setFieldError(key: FieldKey, message: string | null) {
    setFieldErrors((current) => {
      const next = { ...current };
      if (message) next[key] = message;
      else delete next[key];
      return next;
    });
  }

  async function onRegister(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setShowSignupResend(false);
    const phoneCheck = checkPhone(phone.country, phone.national);
    const problems: Partial<Record<FieldKey, string>> = {};
    const first = nameProblem(firstName, 'first', lang);
    if (first) problems.firstName = first;
    const last = nameProblem(lastName, 'last', lang);
    if (last) problems.lastName = last;
    const student = studentNoProblem(studentNo, lang);
    if (student) problems.studentNo = student;
    if (!phoneCheck.ok) problems.phone = phoneProblemText(phoneCheck.reason, phone.country, lang);
    const mail = emailProblem(email, lang);
    if (mail) problems.email = mail;
    const pw = signupPasswordProblem(password, lang);
    if (pw) problems.password = pw;
    if (password !== confirm) problems.confirm = lang === 'tr' ? 'Şifreler aynı değil.' : "Passwords don't match.";
    if (!kvkkConsent) problems.kvkkConsent = lang === 'tr' ? "Devam etmek için Aydınlatma Metni'ni okuduğunu işaretle." : 'Confirm that you have read the privacy notice to continue.';
    if (!termsAccepted) problems.termsAccepted = lang === 'tr' ? "Devam etmek için Kullanım Koşulları'nı kabul etmelisin." : 'You must accept the Terms of Use to continue.';
    setFieldErrors(problems);
    if (Object.keys(problems).length > 0 || !phoneCheck.ok) {
      setError(lang === 'tr' ? 'Kırmızı işaretli alanları düzelt.' : 'Fix the fields marked in red.');
      return;
    }
    if (department === OTHER_DEPARTMENT && !otherDepartment.trim()) {
      setError('Bölüm adını yaz');
      return;
    }
    if (!department) {
      setError('Bölüm seç');
      return;
    }
    if (!classYear) {
      setError('Sınıf seç');
      return;
    }
    const key = email.trim().toLowerCase();
    const captchaToken = takeCaptcha(captcha);
    if (captchaToken === false) return;
    setLoading(true);
    try {
      const response = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName,
          lastName,
          email: key,
          password,
          studentNo: normalizeStudentNo(studentNo),
          department,
          otherDepartment,
          classYear,
          phone: phoneCheck.e164,
          kvkkConsent,
          termsAccepted,
          locale: lang,
          website,
          captchaToken,
          startedAt: registerStartedAt,
        }),
      });
      captcha.reset();
      const payload = (await response.json().catch(() => null)) as { error?: string; field?: string } | null;
      if (!response.ok) {
        const field = FIELD_KEYS.find((item) => item === payload?.field);
        if (field && payload?.error) setFieldError(field, payload.error);
        setShowSignupResend(response.status === 409 && field === 'studentNo');
        setError(userErrorMessage(payload?.error ?? null, lang === 'tr' ? 'Kayıt tamamlanamadı.' : 'Sign-up failed.', lang));
        return;
      }
      setPassword('');
      setConfirm('');
      setSentTo(key);
      setResendIn(RESEND_COOLDOWN_SECONDS);
      setNotice(null);
      setPanel('check-email');
    } catch (err) {
      setError(userErrorMessage(err, lang === 'tr' ? 'Kayıt tamamlanamadı.' : 'Sign-up failed.', lang));
    } finally {
      setLoading(false);
    }
  }

  async function onResendConfirmation() {
    const target = email.trim().toLowerCase();
    if (resendIn > 0) return;
    const invalidEmail = emailProblem(target, lang);
    if (invalidEmail) {
      setError(invalidEmail);
      setNotice(null);
      return;
    }
    setError(null);
    setNotice(null);
    const captchaToken = takeCaptcha(captcha);
    if (captchaToken === false) return;
    setLoading(true);
    try {
      const supabase = createClient();
      const { error: resendError } = await supabase.auth.resend({
        type: 'signup',
        email: target,
        options: { emailRedirectTo: `${window.location.origin}/auth/callback`, captchaToken },
      });
      captcha.reset();
      if (resendError) {
        setError(userErrorMessage(resendError));
        return;
      }
      setSentTo(target);
      setResendIn(RESEND_COOLDOWN_SECONDS);
      setNotice('Bu adres doğrulama bekliyorsa yeni bağlantı gönderildi. Gelen kutunu ve spam klasörünü kontrol et.');
    } catch (err) {
      setError(userErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  async function onForgot(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const key = email.trim().toLowerCase();
    const mail = emailProblem(key, lang);
    if (mail) {
      setError(mail);
      return;
    }
    const captchaToken = takeCaptcha(forgotCaptcha);
    if (captchaToken === false) return;
    setLoading(true);
    try {
      const supabase = createClient();
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(key, {
        redirectTo: `${window.location.origin}/auth/callback?next=/auth/reset`,
        captchaToken,
      });
      forgotCaptcha.reset();
      // Hesap olup olmadığı söylenmez; yalnızca hız sınırı ve bot doğrulaması hataları gösterilir.
      if (
        resetError &&
        (resetError.status === 429 || /rate limit|captcha/i.test(resetError.message) || (resetError as { code?: string }).code === 'captcha_failed')
      ) {
        setError(userErrorMessage(resetError));
        return;
      }
      setForgotSent(true);
    } catch (err) {
      setError(userErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  const title =
    panel === 'register'
      ? 'Kayıt ol'
      : panel === 'check-email'
        ? 'E-postanı kontrol et'
        : panel === 'mfa'
          ? 'İki adımlı doğrulama'
          : 'Giriş yap';

  const resetSteps = [
    {
      title: 'E-posta adresini yaz',
      body: 'Hesabını açarken kullandığın e-posta adresini gir ve bağlantı iste.',
    },
    {
      title: 'Gelen kutunu kontrol et',
      body: 'Birkaç dakika içinde bir sıfırlama e-postası gelir. Gelmezse spam klasörüne bak.',
    },
    {
      title: 'Bağlantıyı aç',
      body: 'Bağlantıyı, isteği yaptığın tarayıcıda aç. Bağlantı kısa süre geçerlidir ve bir kez kullanılır.',
    },
    {
      title: 'Yeni şifreni belirle',
      body: 'En az 10 karakter, harf ve rakam içeren yeni şifreni kaydet.',
    },
  ];

  const forgotModal =
    mounted && forgotOpen
      ? createPortal(
          <>
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="forgot-title"
              className="fixed inset-0 z-[100] overflow-y-auto bg-slate-900/70 backdrop-blur-md"
            >
              <div className="flex min-h-full items-center justify-center px-4 py-6">
                <div
                  className={`${cardClass} relative w-full max-w-md p-6 sm:p-8`}
                  data-scroll-lock-allow=""
                  onClick={(event) => event.stopPropagation()}
                >
                  <button
                    type="button"
                    aria-label="Bilgi"
                    aria-haspopup="dialog"
                    aria-expanded={stepsOpen}
                    onClick={() => setStepsOpen(true)}
                    className="absolute left-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-ink hover:bg-slate-50"
                  >
                    <FiInfo className="h-6 w-6" aria-hidden />
                  </button>
                  <button
                    type="button"
                    aria-label="Kapat"
                    onClick={closeForgot}
                    className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-ink hover:bg-slate-50"
                  >
                    <FiX className="h-5 w-5" aria-hidden />
                  </button>
                  <div className="mb-5 flex flex-col items-center text-center">
                    <BrandMark size="lg" className="mb-3 ring-2 ring-[#221C46]/10" />
                    <h2 id="forgot-title" className="font-display text-xl font-extrabold tracking-tight text-ink">{APP_NAME}</h2>
                    <p className="mt-1 text-xs text-slate-500">{APP_TAGLINE}</p>
                    <p className="mt-3 text-sm font-semibold text-slate-800">Şifremi unuttum</p>
                  </div>
                  {forgotSent ? (
                    <div className="space-y-4 text-center">
                      <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800" role="status">
                        Bu adres kayıtlıysa şifre sıfırlama bağlantısı gönderdik. Gelen kutunu kontrol et.
                      </p>
                      <button type="button" className={primaryButtonClass} onClick={closeForgot}>Girişe dön</button>
                    </div>
                  ) : (
                    <form onSubmit={onForgot} className="space-y-4">
                      <div>
                        <label htmlFor="resetEmail" className={labelClass}>E-posta</label>
                        <input id="resetEmail" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} required className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} />
                      </div>
                      {forgotCaptcha.widget}
                      {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p> : null}
                      <button type="submit" className={primaryButtonClass} disabled={loading}>
                        {loading ? 'Gönderiliyor…' : 'Sıfırlama bağlantısı gönder'}
                      </button>
                    </form>
                  )}
                </div>
              </div>
            </div>
            {stepsOpen ? (
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="reset-steps-title"
                className="fixed inset-0 z-[110] overflow-y-auto bg-slate-900/70 backdrop-blur-md"
                onClick={() => setStepsOpen(false)}
              >
                <div className="flex min-h-full items-center justify-center px-4 py-6">
                  <section
                    className={`${cardClass} w-full max-w-md p-6 sm:p-8`}
                    data-scroll-lock-allow=""
                    onClick={(event) => event.stopPropagation()}
                  >
                    <p id="reset-steps-title" className="text-center text-sm font-semibold text-slate-800">Nasıl sıfırlanır</p>
                    <ol className="mt-6 flex flex-col gap-5">
                      {resetSteps.map((step, index) => (
                        <li key={step.title} className="flex gap-3">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#221C46] text-xs font-semibold text-white">
                            {index + 1}
                          </span>
                          <span>
                            <p className="text-sm font-semibold text-ink">{step.title}</p>
                            <p className="mt-0.5 text-sm leading-relaxed text-slate-600">{step.body}</p>
                          </span>
                        </li>
                      ))}
                    </ol>
                    <p className="mt-6 text-center text-sm">
                      <button type="button" className={linkButtonClass} onClick={() => setStepsOpen(false)}>Kapat</button>
                    </p>
                  </section>
                </div>
              </div>
            ) : null}
          </>,
          document.body,
        )
      : null;

  return (
    <div className={`flex min-h-[100dvh] flex-col items-center bz-canvas px-4 lg:px-10 ${panel === 'login' ? 'justify-center gap-8 py-6 lg:h-[100dvh] lg:overflow-hidden' : 'overflow-y-auto py-6'}`}>
      <div className={`${cardClass} flex w-full max-w-md flex-col p-6 sm:p-8 ${panel === 'login' ? '' : 'my-auto lg:max-w-3xl'}`}>
          <div className="mb-5 flex flex-col items-center text-center lg:mb-4">
            <Link href="/" className="mb-3" aria-label="Ana sayfa">
              <BrandMark size="lg" className="!h-14 !w-14" />
            </Link>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink">{APP_NAME}</h1>
            <p className="mt-1 text-xs font-medium text-ink-muted">{APP_TAGLINE}</p>
            <p className="mt-4 rounded-full bg-grape-50 px-3.5 py-1 text-sm font-semibold text-grape-700">{title}</p>
          </div>

          {notice ? (
            <p className="mb-4 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800" role="status">
              {notice}
            </p>
          ) : null}

          {panel === 'login' ? (
            <form onSubmit={onLogin} className="space-y-4">
                <div>
                  <label htmlFor="email" className={labelClass}>E-posta</label>
                  <input id="email" type="email" inputMode="email" autoComplete="username email" autoCapitalize="none" autoCorrect="off" spellCheck={false} required className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} onBlur={() => setEmail((v) => v.trim())} />
                </div>
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-3">
                    <label htmlFor="password" className="text-sm font-medium text-gray-700">Şifre</label>
                    <button type="button" className={linkButtonClass} aria-haspopup="dialog" aria-expanded={forgotOpen} onClick={openForgot}>
                      Şifremi unuttum
                    </button>
                  </div>
                  <PasswordField id="password" autoComplete="current-password" locale={lang} value={password} onChange={setPassword} />
                </div>
                {captcha.widget}
                {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p> : null}
                <button type="submit" className={primaryButtonClass} disabled={loading}>
                  {loading ? 'Giriş yapılıyor…' : 'Giriş yap'}
                </button>
                <div className="text-center">
                  <p className="text-sm text-slate-600">Doğrulama e-postasını bulamıyor musun?</p>
                  <button
                    type="button"
                    className={linkButtonClass}
                    disabled={loading || resendIn > 0}
                    onClick={() => void onResendConfirmation()}
                  >
                    {resendIn > 0 ? `Tekrar gönder (${resendIn})` : 'Doğrulama e-postasını tekrar gönder'}
                  </button>
                </div>
                {ARJENHUB_UI_ENABLED ? (
                  <>
                    <AuthDivider />
                    <ArjenHubSignInButton disabled={loading} />
                  </>
                ) : null}
                <p className="text-center text-sm text-slate-600">
                  Hesabın yok mu?{' '}
                  <button type="button" className={linkButtonClass} onClick={() => openPanel('register')}>
                    Kayıt ol
                  </button>
                </p>
              </form>
          ) : null}

          {panel === 'register' ? (
            <form onSubmit={onRegister} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="firstName" className={labelClass}>Ad</label>
                <input id="firstName" autoComplete="given-name" autoCapitalize="words" enterKeyHint="next" required maxLength={40} aria-invalid={Boolean(fieldErrors.firstName)} aria-describedby="firstName-err" className={`${inputClass}${fieldErrors.firstName ? ' !border-red-300' : ''}`} value={firstName} onChange={(e) => { setFirstName(e.target.value); setFieldError('firstName', null); }} onBlur={() => { if (firstName.trim()) { setFirstName(tidyName(firstName, lang)); setFieldError('firstName', nameProblem(firstName, 'first', lang)); } }} />
                <FieldError id="firstName-err" message={fieldErrors.firstName} />
              </div>
              <div>
                <label htmlFor="lastName" className={labelClass}>Soyad</label>
                <input id="lastName" autoComplete="family-name" autoCapitalize="words" enterKeyHint="next" required maxLength={40} aria-invalid={Boolean(fieldErrors.lastName)} aria-describedby="lastName-err" className={`${inputClass}${fieldErrors.lastName ? ' !border-red-300' : ''}`} value={lastName} onChange={(e) => { setLastName(e.target.value); setFieldError('lastName', null); }} onBlur={() => { if (lastName.trim()) { setLastName(tidyName(lastName, lang)); setFieldError('lastName', nameProblem(lastName, 'last', lang)); } }} />
                <FieldError id="lastName-err" message={fieldErrors.lastName} />
              </div>
              <div>
                <label htmlFor="studentNo" className={labelClass}>Öğrenci no</label>
                <input id="studentNo" inputMode="text" autoCapitalize="characters" autoCorrect="off" spellCheck={false} autoComplete="off" enterKeyHint="next" required maxLength={STUDENT_NO_MAX} placeholder="202100184" aria-invalid={Boolean(fieldErrors.studentNo)} aria-describedby="studentNo-err" className={`${inputClass}${fieldErrors.studentNo ? ' !border-red-300' : ''}`} value={studentNo} onChange={(e) => { setStudentNo(normalizeStudentNo(e.target.value)); setFieldError('studentNo', null); }} onBlur={() => { if (studentNo) setFieldError('studentNo', studentNoProblem(studentNo, lang)); }} />
                <FieldError id="studentNo-err" message={fieldErrors.studentNo} />
              </div>
              <div>
                <label htmlFor="phone" className={labelClass}>Telefon</label>
                <PhoneField id="phone" required locale={lang} value={phone} onChange={(next) => { setPhone(next); setFieldError('phone', null); }} error={fieldErrors.phone} />
              </div>
              <div>
                <label htmlFor="department" className={labelClass}>Bölüm</label>
                <FormSelect
                  id="department"
                  placeholder="Seç"
                  value={department}
                  options={DEPARTMENT_CHOICES}
                  onChange={(next) => {
                    setDepartment(next);
                    const allowed = new Set(classOptions(next).map((item) => item.value));
                    setClassYear((current) => (allowed.has(current) ? current : ''));
                  }}
                />
              </div>
              {department === OTHER_DEPARTMENT ? (
                <div>
                  <label htmlFor="departmentOther" className={labelClass}>Bölümün</label>
                  <input
                    id="departmentOther"
                    required
                    className={inputClass}
                    placeholder="Örneğin Coğrafya"
                    value={otherDepartment}
                    onChange={(e) => setOtherDepartment(e.target.value)}
                  />
                </div>
              ) : null}
              <div>
                <label htmlFor="classYear" className={labelClass}>Sınıf</label>
                <FormSelect
                  id="classYear"
                  placeholder="Seç"
                  value={classYear}
                  options={classOptions(department)}
                  onChange={setClassYear}
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="regEmail" className={labelClass}>E-posta</label>
                <input id="regEmail" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="next" required maxLength={254} aria-invalid={Boolean(fieldErrors.email)} aria-describedby="regEmail-err" className={`${inputClass}${fieldErrors.email ? ' !border-red-300' : ''}`} value={email} onChange={(e) => { setEmail(e.target.value); setFieldError('email', null); }} onBlur={() => { const v = email.trim(); setEmail(v); if (v) setFieldError('email', emailProblem(v, lang)); }} />
                <FieldError id="regEmail-err" message={fieldErrors.email} />
              </div>
              <div>
                <label htmlFor="regPassword" className={labelClass}>Şifre</label>
                <PasswordField id="regPassword" autoComplete="new-password" strength locale={lang} value={password} onChange={(v) => { setPassword(v); setFieldError('password', null); }} error={fieldErrors.password} />
              </div>
              <div>
                <label htmlFor="regConfirm" className={labelClass}>Şifre tekrar</label>
                <PasswordField id="regConfirm" autoComplete="new-password" locale={lang} value={confirm} onChange={(v) => { setConfirm(v); setFieldError('confirm', null); }} error={fieldErrors.confirm ?? (confirm && password && confirm.length >= password.length && confirm !== password ? (lang === 'tr' ? 'Şifreler aynı değil.' : "Passwords don't match.") : null)} />
              </div>
              </div>
              <div className="space-y-2.5">
                <div>
                  <label htmlFor="kvkkConsent" className="flex items-start gap-2.5 text-sm text-slate-600">
                    <input
                      id="kvkkConsent"
                      type="checkbox"
                      required
                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-grape-600 focus:ring-grape-500"
                      checked={kvkkConsent}
                      aria-invalid={Boolean(fieldErrors.kvkkConsent)}
                      aria-describedby="kvkkConsent-err"
                      onChange={(e) => { setKvkkConsent(e.target.checked); setFieldError('kvkkConsent', null); }}
                    />
                    <span>
                      <Link href="/kvkk" target="_blank" className="font-medium text-ink underline">Aydınlatma Metni</Link>&apos;ni okudum.
                    </span>
                  </label>
                  <FieldError id="kvkkConsent-err" message={fieldErrors.kvkkConsent} />
                </div>
                <div>
                  <label htmlFor="termsAccepted" className="flex items-start gap-2.5 text-sm text-slate-600">
                    <input
                      id="termsAccepted"
                      type="checkbox"
                      required
                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-grape-600 focus:ring-grape-500"
                      checked={termsAccepted}
                      aria-invalid={Boolean(fieldErrors.termsAccepted)}
                      aria-describedby="termsAccepted-err"
                      onChange={(e) => { setTermsAccepted(e.target.checked); setFieldError('termsAccepted', null); }}
                    />
                    <span>
                      <Link href="/kullanim-sartlari" target="_blank" className="font-medium text-ink underline">Kullanım Koşulları</Link>&apos;nı okudum ve kabul ediyorum.
                    </span>
                  </label>
                  <FieldError id="termsAccepted-err" message={fieldErrors.termsAccepted} />
                </div>
                <p className="text-xs text-ink-muted">
                  Ayrıntılar için{' '}
                  <Link href="/gizlilik" target="_blank" className="underline">Gizlilik Politikası</Link> ve{' '}
                  <Link href="/cerez" target="_blank" className="underline">Çerez Politikası</Link>.
                </p>
              </div>
              <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
                <label htmlFor="website">Web sitesi</label>
                <input id="website" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
              </div>
              {captcha.widget}
              {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p> : null}
              {showSignupResend ? (
                <div className="rounded-xl bg-amber-50 px-3 py-3 text-center text-sm text-amber-900">
                  <p>Bu numara önceki doğrulanmamış kaydından kalmış olabilir. E-postanı doğrulamadıysan yeni bağlantı iste.</p>
                  <button
                    type="button"
                    className={`${linkButtonClass} mt-1`}
                    disabled={loading || resendIn > 0}
                    onClick={() => void onResendConfirmation()}
                  >
                    {resendIn > 0 ? `Tekrar gönder (${resendIn})` : 'Doğrulama e-postasını tekrar gönder'}
                  </button>
                </div>
              ) : null}
              <button type="submit" className={primaryButtonClass} disabled={loading}>
                {loading ? 'Kaydediliyor…' : 'Kaydı tamamla'}
              </button>
              <p className="text-center text-sm text-slate-600">
                Zaten hesabın var mı?{' '}
                <button type="button" className={linkButtonClass} onClick={() => openPanel('login')}>Giriş yap</button>
              </p>
            </form>
          ) : null}

          {panel === 'mfa' ? (
            <MfaStep
              mode={mfaMode}
              onDone={() => {
                router.replace(homePathForRole(mfaRole ?? 'student'));
                router.refresh();
              }}
              onCancel={() => {
                void (async () => {
                  try {
                    await createClient().auth.signOut();
                  } catch {
                    // yoksay
                  }
                  setMfaRole(null);
                  openPanel('login');
                })();
              }}
            />
          ) : null}

          {panel === 'check-email' ? (
            <div className="space-y-4 text-center">
              <p className="text-sm leading-relaxed text-slate-600">
                Kaydını aldık. <span className="font-semibold text-ink">{sentTo}</span> adresine bir doğrulama bağlantısı gönderdik. Bağlantıya tıklayınca e-postan doğrulanır ve giriş yapabilirsin.
              </p>
              <p className="text-xs text-slate-500">
                E-posta gelmediyse spam klasörüne bak veya aşağıdaki düğmeyle yeni bir doğrulama bağlantısı iste.
              </p>
              {captcha.widget}
              {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p> : null}
              <button type="button" className={`${btnSecondary} w-full justify-center`} disabled={loading || resendIn > 0} onClick={() => void onResendConfirmation()}>
                {resendIn > 0 ? `Tekrar gönder (${resendIn})` : 'Doğrulama e-postasını tekrar gönder'}
              </button>
              <button type="button" className={linkButtonClass} onClick={() => openPanel('login')}>
                Giriş ekranına dön
              </button>
            </div>
          ) : null}
      </div>
      {DEMO_UI_ENABLED && panel === 'login' ? (
        <div className="w-full max-w-md text-center">
          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={demoOpen}
            className="text-[11px] font-medium uppercase tracking-wide text-slate-400 hover:text-slate-600"
            onClick={() => setDemoOpen(true)}
          >
            Geçici demo
          </button>
        </div>
      ) : null}
      {DEMO_UI_ENABLED && mounted && demoOpen
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Geçici demo"
              className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/70 px-4 backdrop-blur-md"
              onClick={() => setDemoOpen(false)}
            >
              <div
                className={`${cardClass} w-full max-w-sm p-4`}
                data-scroll-lock-allow=""
                onClick={(event) => event.stopPropagation()}
              >
                <p className="px-1 pb-3 text-center text-[11px] font-medium uppercase tracking-wide text-slate-400">
                  Geçici demo
                </p>
                <div className="flex flex-col gap-2">
                  {DEMO_ACCOUNTS.map((account) => (
                    <button
                      key={account.email}
                      type="button"
                      className={`${btnSecondary} w-full justify-center px-3 py-2 text-sm`}
                      disabled={loading}
                      onClick={() => {
                        setDemoOpen(false);
                        setError(null);
                        setLoading(true);
                        void enterDemo(account.role).finally(() => setLoading(false));
                      }}
                    >
                      {account.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
      {forgotModal}
    </div>
  );
}
