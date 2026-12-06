'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BrandMark } from '@/components/brand/BrandMark';
import { APP_NAME, APP_TAGLINE } from '@/lib/brand';
import { createClient } from '@/utils/supabase/client';
import { labelClass, linkButtonClass, primaryButtonClass } from '@/components/auth/authStyles';
import { PasswordField } from '@/components/auth/PasswordField';
import { cardClass } from '@/components/ui/styles';
import { signupPasswordProblem } from '@/lib/auth/signup';
import { toErrorLocale, userErrorMessage } from '@/lib/i18n/error-messages';
import { useLocale } from '@/lib/i18n/LocaleProvider';

type State = 'checking' | 'ready' | 'no-session' | 'done';

/** Şifre sıfırlama bağlantısından gelen (oturumu açılmış) kullanıcı burada yeni şifresini belirler. */
export default function ResetPasswordPage() {
  const router = useRouter();
  const { locale: siteLocale } = useLocale();
  const lang = toErrorLocale(siteLocale);
  const [state, setState] = useState<State>('checking');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (active) setState(user ? 'ready' : 'no-session');
      } catch {
        if (active) setState('no-session');
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const problem = signupPasswordProblem(password, lang);
    if (problem) {
      setError(problem);
      return;
    }
    if (password !== confirm) {
      setError(lang === 'tr' ? 'Şifreler aynı değil.' : "Passwords don't match.");
      return;
    }
    setLoading(true);
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(userErrorMessage(updateError, null, lang));
        return;
      }
      setPassword('');
      setConfirm('');
      setState('done');
      window.setTimeout(() => {
        router.replace('/');
        router.refresh();
      }, 1500);
    } catch (err) {
      setError(userErrorMessage(err, null, lang));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bz-canvas px-4 py-6">
      <div className={`${cardClass} flex w-full max-w-md flex-col p-6 sm:p-8`}>
        <div className="mb-5 flex flex-col items-center text-center">
          <Link href="/" className="mb-3" aria-label="Ana sayfa">
            <BrandMark size="lg" className="!h-14 !w-14" />
          </Link>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink">{APP_NAME}</h1>
          <p className="mt-1 text-xs font-medium text-ink-muted">{APP_TAGLINE}</p>
          <p className="mt-4 rounded-full bg-grape-50 px-3.5 py-1 text-sm font-semibold text-grape-700">Yeni şifre</p>
        </div>

        {state === 'checking' ? <p className="text-center text-sm text-slate-500" role="status">Kontrol ediliyor…</p> : null}

        {state === 'no-session' ? (
          <div className="space-y-4 text-center">
            <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
              Şifre sıfırlama bağlantısının süresi dolmuş ya da bu tarayıcıda açılmamış. Giriş ekranından yeni bir bağlantı iste.
            </p>
            <Link href="/login" className={linkButtonClass}>Giriş ekranına dön</Link>
          </div>
        ) : null}

        {state === 'done' ? (
          <p className="rounded-xl bg-emerald-50 px-3 py-2 text-center text-sm text-emerald-800" role="status">
            Şifren güncellendi. Yönlendiriliyorsun…
          </p>
        ) : null}

        {state === 'ready' ? (
          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <label htmlFor="newPassword" className={labelClass}>Yeni şifre</label>
              <PasswordField id="newPassword" autoComplete="new-password" strength locale={lang} value={password} onChange={setPassword} />
            </div>
            <div>
              <label htmlFor="newConfirm" className={labelClass}>Yeni şifre tekrar</label>
              <PasswordField id="newConfirm" autoComplete="new-password" locale={lang} value={confirm} onChange={setConfirm} />
            </div>
            {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p> : null}
            <button type="submit" className={primaryButtonClass} disabled={loading}>
              {loading ? 'Kaydediliyor…' : 'Şifreyi kaydet'}
            </button>
          </form>
        ) : null}
      </div>
    </div>
  );
}
