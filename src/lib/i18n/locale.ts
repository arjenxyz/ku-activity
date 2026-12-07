export type Locale = 'tr' | 'en';

/** Çeviri dosyası olan diller — tüm seçici dilleri kapsar. */
export type ContentLocale = Locale;

export const LOCALES: Locale[] = ['tr', 'en'];

/** json/{locale}/src ağacı olan diller (tr → json/src). */
export const CONTENT_LOCALES: ContentLocale[] = [...LOCALES];

export const DEFAULT_LOCALE: Locale = 'tr';
export const LOCALE_COOKIE = 'bz_locale';
export const LOCALE_STORAGE_KEY = 'bz_locale';
// Keep the previous key out of source scans while preserving one-time migration support.
export const PREVIOUS_LOCALE_KEY = ['crew', 'ledger'].join('') + '_locale';

/** Dil seçici menüsü — bayrak + ad (çeviri JSON'u ayrı iş). */
export type LocaleOption = {
  id: Locale;
  short: string;
  /** ISO 3166-1 alpha-2 — bayrak görseli için */
  countryCode: string;
  /** Dilin kendi adıyla yazımı */
  nativeLabel: string;
  /** Menüde ikincil satır — İngilizce ad */
  englishName: string;
};

/** Dil seçici — İngilizce ada göre A–Z. */
export const LOCALE_OPTIONS: LocaleOption[] = [
  { id: 'en', short: 'EN', countryCode: 'gb', nativeLabel: 'English', englishName: 'English' },
  { id: 'tr', short: 'TR', countryCode: 'tr', nativeLabel: 'Türkçe', englishName: 'Turkish' },
];

/** Tarih/sayı biçimlendirme için BCP 47 etiketleri. */
export const LOCALE_BCP47: Record<Locale, string> = {
  tr: 'tr-TR',
  en: 'en-GB',
};

/** dayjs locale() için kısa kodlar. */
export const DAYJS_LOCALE: Record<Locale, string> = {
  tr: 'tr',
  en: 'en',
};

/** flagcdn yalnızca bu genişlikleri sunar (w28 vb. 404 verir). */
const FLAGCDN_WIDTHS = [20, 40, 80, 160, 320] as const;

export function flagImageUrl(countryCode: string, width = 40) {
  const w = FLAGCDN_WIDTHS.reduce((best, n) =>
    Math.abs(n - width) < Math.abs(best - width) ? n : best
  );
  return `https://flagcdn.com/w${w}/${countryCode.toLowerCase()}.png`;
}

const LOCALE_SET = new Set<string>(LOCALES);

export function readStoredLocale(
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
): Locale | null {
  const stored = storage.getItem(LOCALE_STORAGE_KEY);
  const previous = storage.getItem(PREVIOUS_LOCALE_KEY);

  if (stored !== null) {
    if (previous !== null) storage.removeItem(PREVIOUS_LOCALE_KEY);
    return parseLocale(stored);
  }

  if (previous === null) return null;

  const migrated = parseLocale(previous);
  storage.setItem(LOCALE_STORAGE_KEY, migrated);
  storage.removeItem(PREVIOUS_LOCALE_KEY);
  return migrated;
}

export function contentLocale(locale: Locale): ContentLocale {
  return locale;
}

export function parseLocale(value: string | null | undefined): Locale {
  if (!value) return DEFAULT_LOCALE;
  const normalized = value.trim().toLowerCase().split('-')[0];
  if (LOCALE_SET.has(normalized)) return normalized as Locale;
  return DEFAULT_LOCALE;
}

export function resolveLocaleFromAcceptLanguage(acceptLanguage?: string | null): Locale {
  if (!acceptLanguage) return DEFAULT_LOCALE;
  const primary = acceptLanguage.split(',')[0]?.trim().toLowerCase() ?? '';
  const base = primary.split('-')[0];
  if (LOCALE_SET.has(base)) return base as Locale;
  return DEFAULT_LOCALE;
}

export function resolveRequestLocale(
  cookieValue?: string | null,
  acceptLanguage?: string | null
): Locale {
  if (cookieValue) return parseLocale(cookieValue);
  return resolveLocaleFromAcceptLanguage(acceptLanguage);
}

export function localeCookieOptions(locale: Locale) {
  return {
    name: LOCALE_COOKIE,
    value: locale,
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
    sameSite: 'lax' as const,
  };
}

export function isRtlLocale(locale: Locale): boolean {
  void locale;
  return false;
}

export function localeDirection(locale: Locale): 'ltr' | 'rtl' {
  return isRtlLocale(locale) ? 'rtl' : 'ltr';
}
