'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { cardClass } from '@/components/ui/styles';

type Prefs = {
  reminders_enabled: boolean;
  reminder_2h_enabled: boolean;
  event_updates_enabled: boolean;
  quiet_hours_enabled: boolean;
  suppressed: boolean;
};
type Key = Exclude<keyof Prefs, 'suppressed'>;

const OPTIONS: { key: Key; title: string; body: string }[] = [
  {
    key: 'reminders_enabled',
    title: 'Etkinlik hatırlatmaları',
    body: 'Etkinlikten 24 saat önce kısa bir hatırlatma ve ödemen eksikse kayıt başına tek bir ödeme hatırlatması.',
  },
  {
    key: 'reminder_2h_enabled',
    title: '2 saat kala hatırlatma',
    body: 'Etkinlik başlamadan yaklaşık iki saat önce, QR kodunu hazır tutman için.',
  },
  {
    key: 'event_updates_enabled',
    title: 'Saat ve yer değişiklikleri',
    body: 'Kayıtlı olduğun etkinliğin saati veya yeri değişirse. Aynı anda yapılan değişiklikleri tek e-postada toplarız.',
  },
  {
    key: 'quiet_hours_enabled',
    title: 'Gece sessizliği (22.00 – 08.00)',
    body: 'Acil olmayan e-postaları sabaha erteleriz. 2 saat kala hatırlatma ve iptal bildirimleri yine de hemen gelir.',
  },
];

const CATEGORY_KEYS: Record<string, Key[]> = {
  reminders: ['reminders_enabled'],
  reminder_2h: ['reminder_2h_enabled'],
  event_updates: ['event_updates_enabled'],
  all: ['reminders_enabled', 'reminder_2h_enabled', 'event_updates_enabled'],
};

export function PreferencesForm() {
  const params = useSearchParams();
  const token = params.get('t');
  const category = params.get('c');
  const query = useMemo(() => (token ? `?t=${encodeURIComponent(token)}` : ''), [token]);

  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'unauthorized' | 'error'>('loading');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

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
    async (patch: Partial<Record<Key, boolean>>, message: string) => {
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
        setNotice(message);
      } catch {
        setNotice('Kaydedemedik. Birazdan tekrar dener misin?');
      } finally {
        setSaving(false);
      }
    },
    [query]
  );

  const suggested = category ? CATEGORY_KEYS[category] : undefined;
  const suggestionActive = Boolean(prefs && suggested?.some((key) => prefs[key]));

  return (
    <div className={`${cardClass} p-6 sm:p-8`}>
      <p className="bz-chip">E-posta tercihleri</p>
      <h1 className="bz-heading mt-3 text-2xl">Sana ne zaman yazalım?</h1>
      <p className="mt-2 text-sm text-ink-soft">
        Kayıt, ödeme, iade ve iptal e-postaları işlemlerinle ilgili olduğu için her zaman gönderilir. Aşağıdakileri ise
        istediğin gibi açıp kapatabilirsin.
      </p>

      {state === 'loading' ? <p className="mt-6 text-sm text-ink-muted">Yükleniyor…</p> : null}
      {state === 'unauthorized' ? (
        <div className="mt-6 rounded-2xl bg-blush-100 px-4 py-3 text-sm text-ink">
          Bu bağlantı geçersiz ya da süresi dolmuş. E-postadaki bağlantıyı yeniden açabilir veya{' '}
          <Link href="/login" className="font-semibold underline">
            giriş yapıp
          </Link>{' '}
          bu sayfaya dönebilirsin.
        </div>
      ) : null}
      {state === 'error' ? (
        <p className="mt-6 rounded-2xl bg-blush-100 px-4 py-3 text-sm">Tercihlerini şu an yükleyemedik. Birazdan tekrar dener misin?</p>
      ) : null}

      {state === 'ready' && prefs ? (
        <>
          {email ? <p className="mt-4 text-xs text-ink-muted">Adres: {email}</p> : null}
          {prefs.suppressed ? (
            <p className="mt-4 rounded-2xl bg-sun-100 px-4 py-3 text-sm text-ink">
              Bu adrese gönderdiğimiz bir e-posta geri döndü veya spam olarak işaretlendi, bu yüzden şu an hiçbir e-posta
              göndermiyoruz. Adresin değiştiyse profilinden güncelleyebilirsin.
            </p>
          ) : null}

          {suggested && suggestionActive ? (
            <div className="mt-5 rounded-2xl border border-grape-200 bg-grape-50 p-4">
              <p className="text-sm text-ink">
                {category === 'all'
                  ? 'Hatırlatma ve değişiklik e-postalarının hepsini kapatmak ister misin?'
                  : `“${OPTIONS.find((o) => o.key === suggested[0])?.title}” e-postalarını kapatmak ister misin?`}
              </p>
              <button
                type="button"
                className="bz-btn mt-3"
                disabled={saving}
                onClick={() =>
                  save(Object.fromEntries(suggested.map((key) => [key, false])), 'Tamam, bu e-postaları artık göndermeyeceğiz.')
                }
              >
                Evet, kapat
              </button>
            </div>
          ) : null}

          <ul className="mt-6 space-y-3">
            {OPTIONS.map((option) => {
              const disabled = saving || (option.key === 'reminder_2h_enabled' && !prefs.reminders_enabled);
              return (
                <li key={option.key} className="flex items-start gap-4 rounded-2xl border border-grape-100 bg-white p-4">
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-ink">{option.title}</p>
                    <p className="mt-1 text-xs leading-5 text-ink-soft">{option.body}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={prefs[option.key]}
                    aria-label={option.title}
                    disabled={disabled}
                    onClick={() =>
                      save({ [option.key]: !prefs[option.key] }, prefs[option.key] ? 'Kapattık.' : 'Açtık.')
                    }
                    className={`relative mt-1 inline-flex h-7 w-12 shrink-0 items-center rounded-full transition ${
                      prefs[option.key] && !disabled ? 'bg-grape-600' : prefs[option.key] ? 'bg-grape-300' : 'bg-slate-300'
                    } disabled:cursor-not-allowed`}
                  >
                    <span
                      className={`inline-block h-5 w-5 rounded-full bg-white shadow transition ${
                        prefs[option.key] ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="mt-4 min-h-5 text-sm text-mint-600" aria-live="polite">
            {notice}
          </p>
        </>
      ) : null}

      <Link href="/" className="bz-btn-ghost mt-4">
        Ana sayfa
      </Link>
    </div>
  );
}
