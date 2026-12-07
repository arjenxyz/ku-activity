'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BrandMark } from '@/components/brand/BrandMark';
import { APP_NAME, APP_TAGLINE } from '@/lib/brand';
import { createClient } from '@/utils/supabase/client';
import { inputClass, labelClass, linkButtonClass, primaryButtonClass } from '@/components/auth/authStyles';
import { cardClass } from '@/components/ui/styles';
import { toErrorLocale, userErrorMessage, type ErrorLocale } from '@/lib/i18n/error-messages';
import { useLocale } from '@/lib/i18n/LocaleProvider';
import { homePathForRole, isAppRole, type AppRole } from '@/lib/auth/roles';
import { captchaBlocker, useTurnstile } from '@/components/ui/Turnstile';
import { parseConfirmStatus, statusFromAuthError, type ConfirmStatus } from '@/lib/auth/confirm-result';

const RESEND_COOLDOWN_SECONDS = 60;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Account = { email: string | null; role: AppRole | null; active: boolean; approvalStatus: string | null } | null;
type View = 'checking' | ConfirmStatus | 'success-inactive' | 'success-no-session';

const T = {
  tr: {
    badge: 'E-posta doğrulama',
    checking: 'Doğrulama sonucu kontrol ediliyor…',
    successTitle: 'E-postan doğrulandı',
    successBody: 'Hesabın aktif ve giriş yaptın. Etkinliklere kaydolabilirsin.',
    successAs: 'Doğrulanan adres:',
    continue: 'Devam et',
    inactiveTitle: 'E-postan doğrulandı, hesabın pasif',
    inactiveBody: 'E-posta adresin doğrulandı ama hesabın şu an kapalı. Yönetici hesabını açana kadar giriş yapamazsın.',
    noSessionTitle: 'E-postan doğrulandı',
    noSessionBody: 'Doğrulama tamamlandı. E-posta adresin ve şifrenle giriş yapabilirsin.',
    verifiedTitle: 'E-postan doğrulandı',
    verifiedBody:
      'Hesabın doğrulandı, ama bağlantı kaydı başlattığın tarayıcıdan farklı bir yerde açıldığı (ya da daha önce kullanıldığı) için burada oturum açılmadı. E-posta adresin ve şifrenle giriş yap.',
    expiredTitle: 'Doğrulama reddedildi: bağlantının süresi dolmuş',
    expiredBody:
      'Bu bağlantının süresi dolmuş ya da daha önce kullanılmış. Hesabını daha önce doğruladıysan doğrudan giriş yapabilirsin. Doğrulamadıysan aşağıdan yeni bağlantı iste.',
    invalidTitle: 'Doğrulama reddedildi: bağlantı geçersiz',
    invalidBody:
      'Doğrulama bağlantısı eksik ya da bozuk. E-postadaki düğmeye doğrudan tıkla; bağlantıyı kopyaladıysan tamamını kopyaladığından emin ol. Gerekirse aşağıdan yeni bağlantı iste.',
    errorTitle: 'Doğrulama şu an tamamlanamadı',
    errorBody: 'Beklenmeyen bir hata oldu. Birkaç dakika sonra e-postadaki bağlantıya tekrar tıkla ya da yeni bağlantı iste.',
    login: 'Giriş yap',
    home: 'Ana sayfaya dön',
    resendTitle: 'Yeni doğrulama bağlantısı iste',
    email: 'E-posta',
    resend: 'Yeni bağlantı gönder',
    sending: 'Gönderiliyor…',
    wait: (s: number) => `Tekrar göndermek için ${s} sn`,
    badEmail: 'Geçerli bir e-posta adresi gir.',
    sent: 'Bu adres doğrulama bekliyorsa yeni bağlantı gönderildi. Gelen kutunu ve spam klasörünü kontrol et.',
    resendFail: 'Bağlantı gönderilemedi. Biraz sonra tekrar dene.',
  },
  en: {
    badge: 'E-mail confirmation',
    checking: 'Checking the confirmation result…',
    successTitle: 'Your e-mail is confirmed',
    successBody: 'Your account is active and you are signed in. You can now sign up for events.',
    successAs: 'Confirmed address:',
    continue: 'Continue',
    inactiveTitle: 'E-mail confirmed, account inactive',
    inactiveBody: 'Your e-mail address is confirmed, but your account is currently disabled. You cannot sign in until an admin enables it.',
    noSessionTitle: 'Your e-mail is confirmed',
    noSessionBody: 'Confirmation is complete. Sign in with your e-mail address and password.',
    verifiedTitle: 'Your e-mail is confirmed',
    verifiedBody:
      'Your account is confirmed, but you were not signed in here because the link was opened in a different browser from the one you signed up in (or was already used). Sign in with your e-mail address and password.',
    expiredTitle: 'Confirmation rejected: the link has expired',
    expiredBody:
      'This link has expired or was already used. If you already confirmed your account, just sign in. If not, request a new link below.',
    invalidTitle: 'Confirmation rejected: invalid link',
    invalidBody:
      'The confirmation link is incomplete or broken. Click the button in the e-mail directly; if you copied the link, make sure you copied all of it. Request a new link below if needed.',
    errorTitle: 'Confirmation could not be completed',
    errorBody: 'Something unexpected went wrong. Click the link in the e-mail again in a few minutes, or request a new link.',
    login: 'Sign in',
    home: 'Back to home',
    resendTitle: 'Request a new confirmation link',
    email: 'E-mail',
    resend: 'Send new link',
    sending: 'Sending…',
    wait: (s: number) => `Resend available in ${s}s`,
    badEmail: 'Enter a valid e-mail address.',
    sent: 'If this address is waiting for confirmation, a new link has been sent. Check your inbox and spam folder.',
    resendFail: 'Could not send the link. Try again shortly.',
  },
} as const;

/** `?status=` değerini okur; Supabase hatayı `#error_code=` parçasında gönderdiyse onu esas alır. */
function readStatus(): ConfirmStatus {
  const query = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  if (hash.get('error') || hash.get('error_code')) {
    return statusFromAuthError(hash.get('error_code'), hash.get('error_description'));
  }
  return parseConfirmStatus(query.get('status')) ?? 'invalid';
}

async function loadAccount(): Promise<Account> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from('profiles').select('role, is_active, approval_status').eq('id', user.id).maybeSingle();
  return {
    email: user.email ?? null,
    role: isAppRole(data?.role) ? data.role : null,
    active: data ? data.is_active !== false : true,
    approvalStatus: data?.approval_status ?? null,
  };
}

export default function EmailConfirmedPage() {
  const router = useRouter();
  const { locale: siteLocale } = useLocale();
  const lang: ErrorLocale = toErrorLocale(siteLocale);
  const t = T[lang];
  const [view, setView] = useState<View>('checking');
  const [account, setAccount] = useState<Account>(null);

  useEffect(() => {
    let active = true;
    const status = readStatus();
    // Hata parçasını adres çubuğundan temizle; yenilemede aynı sonuç görünsün.
    if (window.location.hash) {
      window.history.replaceState(null, '', `${window.location.pathname}?status=${status}`);
    }
    if (status !== 'success') {
      setView(status);
      return;
    }
    (async () => {
      try {
        const acc = await loadAccount();
        if (!active) return;
        setAccount(acc);
        if (acc?.approvalStatus === 'pending' && !acc.active) {
          router.replace('/hesap-onayi');
          router.refresh();
          return;
        }
        if (!acc) setView('success-no-session');
        else if (!acc.active) setView('success-inactive');
        else setView('success');
      } catch {
        if (active) setView('success-no-session');
      }
    })();
    return () => {
      active = false;
    };
  }, [router]);

  const ok = view === 'success' || view === 'success-inactive' || view === 'success-no-session' || view === 'verified';
  const showResend = view === 'expired' || view === 'invalid' || view === 'error';

  let title = '';
  let body = '';
  switch (view) {
    case 'success':
      title = t.successTitle;
      body = t.successBody;
      break;
    case 'success-inactive':
      title = t.inactiveTitle;
      body = t.inactiveBody;
      break;
    case 'success-no-session':
      title = t.noSessionTitle;
      body = t.noSessionBody;
      break;
    case 'verified':
      title = t.verifiedTitle;
      body = t.verifiedBody;
      break;
    case 'expired':
      title = t.expiredTitle;
      body = t.expiredBody;
      break;
    case 'invalid':
      title = t.invalidTitle;
      body = t.invalidBody;
      break;
    case 'error':
      title = t.errorTitle;
      body = t.errorBody;
      break;
    default:
      break;
  }

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bz-canvas px-4 py-6">
      <div className={`${cardClass} flex w-full max-w-md flex-col p-6 sm:p-8`}>
        <div className="mb-5 flex flex-col items-center text-center">
          <Link href="/" className="mb-3" aria-label={t.home}>
            <BrandMark size="lg" className="!h-14 !w-14" />
          </Link>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink">{APP_NAME}</h1>
          <p className="mt-1 text-xs font-medium text-ink-muted">{APP_TAGLINE}</p>
          <p className="mt-4 rounded-full bg-grape-50 px-3.5 py-1 text-sm font-semibold text-grape-700">{t.badge}</p>
        </div>

        {view === 'checking' ? (
          <p className="text-center text-sm text-slate-500" role="status">
            {t.checking}
          </p>
        ) : (
          <div className="space-y-4" data-status={view}>
            <div
              className={`rounded-2xl px-4 py-4 text-center ${
                ok && view !== 'success-inactive' ? 'bg-emerald-50 text-emerald-900' : view === 'success-inactive' ? 'bg-amber-50 text-amber-900' : 'bg-red-50 text-red-800'
              }`}
              role={ok ? 'status' : 'alert'}
            >
              <div aria-hidden className="mb-2 text-3xl leading-none">
                {ok && view !== 'success-inactive' ? '✓' : view === 'success-inactive' ? '!' : '✕'}
              </div>
              <h2 className="text-lg font-bold">{title}</h2>
              <p className="mt-2 text-sm">{body}</p>
              {view === 'success' && account?.email ? (
                <p className="mt-2 text-xs opacity-80">
                  {t.successAs} <strong>{account.email}</strong>
                </p>
              ) : null}
            </div>

            {view === 'success' ? (
              <Link href={account?.role ? homePathForRole(account.role) : '/'} className={`${primaryButtonClass} flex items-center justify-center`}>
                {t.continue}
              </Link>
            ) : view === 'success-inactive' ? (
              <Link href="/" className={`${primaryButtonClass} flex items-center justify-center`}>
                {t.home}
              </Link>
            ) : (
              <Link href="/login" className={`${primaryButtonClass} flex items-center justify-center`}>
                {t.login}
              </Link>
            )}

            {showResend ? <ResendForm lang={lang} /> : null}

            <p className="text-center">
              <Link href="/" className={linkButtonClass}>
                {t.home}
              </Link>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function ResendForm({ lang }: { lang: ErrorLocale }) {
  const t = T[lang];
  const [email, setEmail] = useState('');
  const [wait, setWait] = useState(0);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // BOT-01: Supabase Auth'ta CAPTCHA açıkken yeniden gönderim de Turnstile jetonu ister.
  const captcha = useTurnstile('resend', lang);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setWait((v) => v - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (wait > 0 || loading) return;
    const target = email.trim().toLowerCase();
    setNotice(null);
    if (!EMAIL_RE.test(target)) {
      setError(t.badEmail);
      return;
    }
    const blocked = captchaBlocker(captcha, lang);
    if (blocked) {
      setError(blocked);
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const supabase = createClient();
      const { error: resendError } = await supabase.auth.resend({
        type: 'signup',
        email: target,
        options: { emailRedirectTo: `${window.location.origin}/auth/callback`, captchaToken: captcha.token },
      });
      captcha.reset();
      if (resendError) {
        setError(userErrorMessage(resendError, t.resendFail, lang));
        return;
      }
      setWait(RESEND_COOLDOWN_SECONDS);
      setNotice(t.sent);
    } catch (err) {
      setError(userErrorMessage(err, t.resendFail, lang));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3 rounded-2xl border border-grape-100 p-4" noValidate>
      <p className="text-sm font-semibold text-ink">{t.resendTitle}</p>
      <div>
        <label htmlFor="resendEmail" className={labelClass}>
          {t.email}
        </label>
        <input
          id="resendEmail"
          type="email"
          autoComplete="email"
          className={inputClass}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      {captcha.widget}
      {error ? (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800" role="status">
          {notice}
        </p>
      ) : null}
      <button type="submit" className={primaryButtonClass} disabled={loading || wait > 0}>
        {loading ? t.sending : wait > 0 ? t.wait(wait) : t.resend}
      </button>
    </form>
  );
}
