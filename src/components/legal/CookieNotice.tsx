'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { toErrorLocale } from '@/lib/i18n/error-messages';
import { useLocale } from '@/lib/i18n/LocaleProvider';

/** Çerez Politikası'ndaki tabloda listelenen localStorage anahtarı. */
export const COOKIE_NOTICE_KEY = 'bz_cookie_notice';

/**
 * Bilgilendirme notu: yalnızca zorunlu çerezler kullanıldığı için onay istenmez (KVKK Çerez Rehberi),
 * kullanıcıya bir kez bilgi verilir. Kapatınca tekrar gösterilmez.
 */
export function CookieNotice() {
  const { locale } = useLocale();
  const lang = toErrorLocale(locale);
  const [show, setShow] = useState(false);

  useEffect(() => {
    try {
      setShow(window.localStorage.getItem(COOKIE_NOTICE_KEY) !== '1');
    } catch {
      setShow(false);
    }
  }, []);

  if (!show) return null;

  const dismiss = () => {
    try {
      window.localStorage.setItem(COOKIE_NOTICE_KEY, '1');
    } catch {
      /* depolama kapalıysa yalnızca bu oturumda gizle */
    }
    setShow(false);
  };

  return (
    <div
      role="region"
      aria-label={lang === 'tr' ? 'Çerez bilgilendirmesi' : 'Cookie notice'}
      className="fixed inset-x-3 bottom-3 z-[55] mx-auto max-w-md rounded-2xl bg-white/95 p-4 text-sm text-ink-soft shadow-soft ring-1 ring-grape-100 backdrop-blur sm:left-auto sm:right-4 sm:mx-0 print:hidden"
    >
      <p>
        {lang === 'tr'
          ? 'Yalnızca sitenin çalışması için gereken çerezleri kullanıyoruz; reklam veya takip çerezi yok.'
          : 'We only use cookies needed for the site to work; no advertising or tracking cookies.'}{' '}
        <Link href="/cerez" className="font-medium text-ink underline">
          {lang === 'tr' ? 'Çerez Politikası' : 'Cookie Policy'}
        </Link>
      </p>
      <button type="button" onClick={dismiss} className="bz-btn-ghost mt-3 w-full sm:w-auto">
        {lang === 'tr' ? 'Anladım' : 'Got it'}
      </button>
    </div>
  );
}
