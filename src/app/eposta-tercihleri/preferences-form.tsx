'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { cardClass } from '@/components/ui/styles';
import { useLocale } from '@/lib/i18n/LocaleProvider';

type EmailLocale = 'tr' | 'en';
type Prefs = {
  reminders_enabled: boolean;
  reminder_2h_enabled: boolean;
  event_updates_enabled: boolean;
  quiet_hours_enabled: boolean;
  email_locale: EmailLocale;
  suppressed: boolean;
};
type Key = 'reminders_enabled' | 'reminder_2h_enabled' | 'event_updates_enabled' | 'quiet_hours_enabled';
type Patch = Partial<Pick<Prefs, Key | 'email_locale'>>;

const KEYS: Key[] = ['reminders_enabled', 'reminder_2h_enabled', 'event_updates_enabled', 'quiet_hours_enabled'];

const TEXT = {
  tr: {
    chip: 'E-posta tercihleri',
    title: 'Sana ne zaman yazalım?',
    intro:
      'Kayıt, ödeme, iade ve iptal e-postaları işlemlerinle ilgili olduğu için her zaman gönderilir. Aşağıdakileri ise istediğin gibi açıp kapatabilirsin.',
    loading: 'Yükleniyor…',
    invalidA: 'Bu bağlantı geçersiz ya da süresi dolmuş. E-postadaki bağlantıyı yeniden açabilir veya',
    invalidLink: 'giriş yapıp',
    invalidB: 'bu sayfaya dönebilirsin.',
    error: 'Tercihlerini şu an yükleyemedik. Birazdan tekrar dener misin?',
    address: 'Adres',
    suppressed:
      'Bu adrese gönderdiğimiz bir e-posta geri döndü veya spam olarak işaretlendi, bu yüzden şu an hiçbir e-posta göndermiyoruz. Adresin değiştiyse profilinden güncelleyebilirsin.',
    askAll: 'Hatırlatma ve değişiklik e-postalarının hepsini kapatmak ister misin?',
    askOne: (title: string) => `“${title}” e-postalarını kapatmak ister misin?`,
    confirm: 'Evet, kapat',
    confirmed: 'Tamam, bu e-postaları artık göndermeyeceğiz.',
    on: 'Açtık.',
    off: 'Kapattık.',
    failed: 'Kaydedemedik. Birazdan tekrar dener misin?',
    language: 'E-posta dili',
    languageHint: 'E-postalarını hangi dilde alacağını seç.',
    languageSaved: 'E-posta dilini güncelledik.',
    home: 'Ana sayfa',
    options: {
      reminders_enabled: ['Etkinlik hatırlatmaları', 'Etkinlikten 24 saat önce kısa bir hatırlatma ve ödemen eksikse kayıt başına tek bir ödeme hatırlatması.'],
      reminder_2h_enabled: ['2 saat kala hatırlatma', 'Etkinlik başlamadan yaklaşık iki saat önce, QR kodunu hazır tutman için.'],
      event_updates_enabled: ['Saat ve yer değişiklikleri', 'Kayıtlı olduğun etkinliğin saati veya yeri değişirse. Aynı anda yapılan değişiklikleri tek e-postada toplarız.'],
      quiet_hours_enabled: ['Gece sessizliği (22.00 – 08.00)', 'Acil olmayan e-postaları sabaha erteleriz. 2 saat kala hatırlatma ve iptal bildirimleri yine de hemen gelir.'],
    } as Record<Key, [string, string]>,
  },
  en: {
    chip: 'Email preferences',
    title: 'When should we write to you?',
    intro:
      'Registration, payment, refund and cancellation e-mails are about your transactions, so they are always sent. You can turn the ones below on or off as you like.',
    loading: 'Loading…',
    invalidA: 'This link is invalid or has expired. Open the link in the e-mail again, or',
    invalidLink: 'sign in',
    invalidB: 'and come back to this page.',
    error: "We couldn't load your preferences right now. Could you try again in a moment?",
    address: 'Address',
    suppressed:
      "An e-mail we sent to this address bounced or was marked as spam, so we're not sending any e-mail right now. If your address changed, you can update it in your profile.",
    askAll: 'Do you want to turn off all reminder and change e-mails?',
    askOne: (title: string) => `Do you want to turn off “${title}” e-mails?`,
    confirm: 'Yes, turn off',
    confirmed: "Done, we won't send these e-mails anymore.",
    on: 'Turned on.',
    off: 'Turned off.',
    failed: "We couldn't save that. Could you try again in a moment?",
    language: 'Email language',
    languageHint: 'Choose the language for your e-mails.',
    languageSaved: 'Email language updated.',
    home: 'Home',
    options: {
      reminders_enabled: ['Event reminders', 'A short reminder 24 hours before the event, and a single payment reminder per registration if your payment is missing.'],
      reminder_2h_enabled: ['2-hour reminder', 'About two hours before the event starts, so your QR code is ready.'],
      event_updates_enabled: ['Time and place changes', "If the time or place of an event you're registered for changes. Changes made together arrive in one e-mail."],
      quiet_hours_enabled: ['Quiet night (22:00 – 08:00)', 'We hold non-urgent e-mails until morning. The 2-hour reminder and cancellations still arrive right away.'],
    } as Record<Key, [string, string]>,
  },
} as const;

const CATEGORY_KEYS: Record<string, Key[]> = {
  reminders: ['reminders_enabled'],
  reminder_2h: ['reminder_2h_enabled'],
  event_updates: ['event_updates_enabled'],
  all: ['reminders_enabled', 'reminder_2h_enabled', 'event_updates_enabled'],
};

export function PreferencesForm() {
  const params = useSearchParams();
  const { locale: siteLocale } = useLocale();
  const token = params.get('t');
  const category = params.get('c');
  const query = useMemo(() => (token ? `?t=${encodeURIComponent(token)}` : ''), [token]);

  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'unauthorized' | 'error'>('loading');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Sayfa dili: önce kayıtlı e-posta dili (bağlantı e-postadan geldiyse kişinin dili budur), yoksa site dili
  const lang: EmailLocale = prefs?.email_locale ?? (siteLocale === 'tr' ? 'tr' : 'en');
  const t = TEXT[lang];

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/notifications/preferences${query}`, { cache: 'no-store' })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 401 || res.status === 404) return setState('unauthorized');
        if (!res.ok) return setState('error');
        const data = await res.json();
        setPrefs(data.preferences);
        setEmail(data.email);
        setState('ready');
      })
      .catch(() => !cancelled && setState('error'));
    return () => {
      cancelled = true;
    };
  }, [query]);

  const save = useCallback(
    async (patch: Patch, message: (next: EmailLocale) => string) => {
      setSaving(true);
      setNotice(null);
      try {
        const res = await fetch(`/api/notifications/preferences${query}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        });
        if (!res.ok) throw new Error();
        const data = await res.json();
        setPrefs(data.preferences);
        setNotice(message(data.preferences.email_locale === 'en' ? 'en' : 'tr'));
      } catch {
        setNotice(t.failed);
      } finally {
        setSaving(false);
      }
    },
    [query, t.failed]
  );

  const suggested = category ? CATEGORY_KEYS[category] : undefined;
  const suggestionActive = Boolean(prefs && suggested?.some((key) => prefs[key]));

  return (
    <div className={`${cardClass} p-6 sm:p-8`} lang={lang}>
      <p className="bz-chip">{t.chip}</p>
      <h1 className="bz-heading mt-3 text-2xl">{t.title}</h1>
      <p className="mt-2 text-sm text-ink-soft">{t.intro}</p>

      {state === 'loading' ? <p className="mt-6 text-sm text-ink-muted">{t.loading}</p> : null}
      {state === 'unauthorized' ? (
        <div className="mt-6 rounded-2xl bg-blush-100 px-4 py-3 text-sm text-ink">
          {t.invalidA}{' '}
          <Link href="/login" className="font-semibold underline">
            {t.invalidLink}
          </Link>{' '}
          {t.invalidB}
        </div>
      ) : null}
      {state === 'error' ? <p className="mt-6 rounded-2xl bg-blush-100 px-4 py-3 text-sm">{t.error}</p> : null}

      {state === 'ready' && prefs ? (
        <>
          {email ? (
            <p className="mt-4 text-xs text-ink-muted">
              {t.address}: {email}
            </p>
          ) : null}
          {prefs.suppressed ? <p className="mt-4 rounded-2xl bg-sun-100 px-4 py-3 text-sm text-ink">{t.suppressed}</p> : null}

          {suggested && suggestionActive ? (
            <div className="mt-5 rounded-2xl border border-grape-200 bg-grape-50 p-4">
              <p className="text-sm text-ink">{category === 'all' ? t.askAll : t.askOne(t.options[suggested[0]][0])}</p>
              <button
                type="button"
                className="bz-btn mt-3"
                disabled={saving}
                onClick={() => save(Object.fromEntries(suggested.map((key) => [key, false])), (l) => TEXT[l].confirmed)}
              >
                {t.confirm}
              </button>
            </div>
          ) : null}

          <ul className="mt-6 space-y-3">
            {KEYS.map((key) => {
              const [title, body] = t.options[key];
              const disabled = saving || (key === 'reminder_2h_enabled' && !prefs.reminders_enabled);
              return (
                <li key={key} className="flex items-start gap-4 rounded-2xl border border-grape-100 bg-white p-4">
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-ink">{title}</p>
                    <p className="mt-1 text-xs leading-5 text-ink-soft">{body}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={prefs[key]}
                    aria-label={title}
                    disabled={disabled}
                    onClick={() => save({ [key]: !prefs[key] }, (l) => (prefs[key] ? TEXT[l].off : TEXT[l].on))}
                    className={`relative mt-1 inline-flex h-7 w-12 shrink-0 items-center rounded-full transition ${
                      prefs[key] && !disabled ? 'bg-grape-600' : prefs[key] ? 'bg-grape-300' : 'bg-slate-300'
                    } disabled:cursor-not-allowed`}
                  >
                    <span
                      className={`inline-block h-5 w-5 rounded-full bg-white shadow transition ${
                        prefs[key] ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </li>
              );
            })}
            <li className="flex flex-wrap items-center gap-4 rounded-2xl border border-grape-100 bg-white p-4">
              <div className="flex-1">
                <p className="text-sm font-semibold text-ink">{t.language}</p>
                <p className="mt-1 text-xs leading-5 text-ink-soft">{t.languageHint}</p>
              </div>
              <div role="radiogroup" aria-label={t.language} className="inline-flex rounded-full bg-grape-50 p-1">
                {(['tr', 'en'] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    role="radio"
                    aria-checked={prefs.email_locale === option}
                    disabled={saving}
                    onClick={() =>
                      prefs.email_locale !== option && save({ email_locale: option }, (l) => TEXT[l].languageSaved)
                    }
                    className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                      prefs.email_locale === option ? 'bg-grape-600 text-white' : 'text-ink-soft'
                    }`}
                  >
                    {option === 'tr' ? 'Türkçe' : 'English'}
                  </button>
                ))}
              </div>
            </li>
          </ul>
          <p className="mt-4 min-h-5 text-sm text-mint-600" aria-live="polite">
            {notice}
          </p>
        </>
      ) : null}

      <Link href="/" className="bz-btn-ghost mt-4">
        {t.home}
      </Link>
    </div>
  );
}
