'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useRouter } from 'next/navigation';
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  LOCALE_STORAGE_KEY,
  PREVIOUS_LOCALE_KEY,
  readStoredLocale,
  localeCookieOptions,
  localeDirection,
  parseLocale,
  type Locale,
} from './locale';

type LocaleContextValue = {
  locale: Locale;
  setLocale: (next: Locale) => void;
  isReady: boolean;
};

const LocaleContext = createContext<LocaleContextValue | null>(null);

function applyDocumentLocale(locale: Locale) {
  document.documentElement.lang = locale;
  document.documentElement.dir = localeDirection(locale);
}

function persistLocale(locale: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=${localeCookieOptions(locale).maxAge}; samesite=lax`;
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // ignore storage failures
  }
}

function readCookieValue(name: string) {
  const prefix = `${name}=`;
  const row = document.cookie.split('; ').find((cookie) => cookie.startsWith(prefix));
  return row === undefined ? null : row.slice(prefix.length);
}

export function LocaleProvider({
  children,
  initialLocale = DEFAULT_LOCALE,
}: {
  children: ReactNode;
  initialLocale?: Locale;
}) {
  const router = useRouter();
  const [locale, setLocaleState] = useState<Locale>(initialLocale);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let stored: Locale | null = null;
    try {
      stored = readStoredLocale(localStorage);
    } catch {
      stored = null;
    }

    const cookieValue = readCookieValue(LOCALE_COOKIE);
    const cookieLocale = cookieValue === null ? null : parseLocale(cookieValue);
    const previousCookieValue = readCookieValue(PREVIOUS_LOCALE_KEY);
    const previousCookieLocale =
      previousCookieValue === null ? null : parseLocale(previousCookieValue);
    if (previousCookieValue !== null) {
      document.cookie = `${PREVIOUS_LOCALE_KEY}=; path=/; max-age=0; samesite=lax`;
    }

    const resolved = stored ?? cookieLocale ?? previousCookieLocale ?? initialLocale;
    if (previousCookieValue !== null) persistLocale(resolved);
    setLocaleState(resolved);
    applyDocumentLocale(resolved);
    setIsReady(true);
  }, [initialLocale]);

  const setLocale = useCallback(
    (next: Locale) => {
      setLocaleState(next);
      applyDocumentLocale(next);
      persistLocale(next);
      window.dispatchEvent(new CustomEvent('bz:locale-change', { detail: next }));
      // E-posta dilini de eşitle (yalnızca oturum açmış gerçek kullanıcılar; diğerlerinde 401 döner ve yok sayılır).
      // Türkçe dışındaki her dil İngilizce e-posta alır.
      void fetch('/api/notifications/preferences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email_locale: next === 'tr' ? 'tr' : 'en' }),
        keepalive: true,
      }).catch(() => undefined);
      router.refresh();
    },
    [router]
  );

  const value = useMemo(
    () => ({
      locale,
      setLocale,
      isReady,
    }),
    [locale, setLocale, isReady]
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const context = useContext(LocaleContext);
  if (!context) {
    throw new Error('useLocale must be used within LocaleProvider');
  }
  return context;
}
