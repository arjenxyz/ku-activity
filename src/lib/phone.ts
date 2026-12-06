import {
  AsYouType,
  getCountries,
  getCountryCallingCode,
  isValidPhoneNumber,
  parsePhoneNumberFromString,
  type CountryCode,
} from 'libphonenumber-js/mobile';
import { Metadata } from 'libphonenumber-js/core';
import mobileMetadata from 'libphonenumber-js/mobile/metadata';

/**
 * Telefon numaraları (istemci + sunucu ortak). libphonenumber-js'in "mobile" meta verisi:
 * her ülke için yalnızca cep telefonu numaraları geçerli sayılır ve hane sayısı ülkeye göre
 * tam kontrol edilir (fazlası da azı da kabul edilmez). Saklama biçimi E.164: `+905349685687`.
 */

export type { CountryCode };
export const DEFAULT_PHONE_COUNTRY: CountryCode = 'TR';

export type PhoneProblem = 'required' | 'too_short' | 'too_long' | 'invalid';
export type PhoneCheck =
  | { ok: true; e164: string; country: CountryCode; national: string }
  | { ok: false; reason: PhoneProblem; country: CountryCode | null };

const metadata = new Metadata(mobileMetadata);
const lengthCache = new Map<CountryCode, number[]>();

type NumberingPlanLike = {
  possibleLengths(): number[];
  type?: (t: string) => { possibleLengths(): number[] } | undefined;
};

/** Ülkenin cep telefonu ulusal numara uzunlukları (ülke kodu ve baştaki 0 hariç), ör. TR → [10]. */
export function mobileLengths(country: CountryCode): number[] {
  const cached = lengthCache.get(country);
  if (cached) return cached;
  metadata.selectNumberingPlan(country);
  const plan = metadata.numberingPlan as unknown as NumberingPlanLike;
  const lengths = plan.type?.('MOBILE')?.possibleLengths() ?? plan.possibleLengths();
  const sorted = [...new Set(lengths)].sort((a, b) => a - b);
  lengthCache.set(country, sorted);
  return sorted;
}

export function maxNationalLength(country: CountryCode): number {
  const lengths = mobileLengths(country);
  return lengths[lengths.length - 1] ?? 15;
}

export function callingCode(country: CountryCode): string {
  return getCountryCallingCode(country);
}

export function isPhoneCountry(value: unknown): value is CountryCode {
  return typeof value === 'string' && (getCountries() as string[]).includes(value);
}

/** Yazılan ulusal kısmı rakamlara indirger; baştaki 0 (ülke içi arama öneki) atılır, fazlası kesilir. */
export function cleanNational(raw: string, country: CountryCode): string {
  const digits = raw.replace(/\D/g, '').replace(/^0+/, '');
  return digits.slice(0, maxNationalLength(country));
}

/**
 * `+` veya `00` ile başlayan bir girişten ülkeyi bulur. Çağrı kodu birden çok ülkeye aitse
 * (ör. +1, +7) numaradan ayırt edilir; edilemezse `fallback` korunur.
 */
export function splitInternational(
  raw: string,
  fallback: CountryCode = DEFAULT_PHONE_COUNTRY
): { country: CountryCode; national: string } | null {
  const trimmed = raw.trim();
  if (!/^(\+|00)/.test(trimmed)) return null;
  const digits = trimmed.replace(/^00/, '').replace(/\D/g, '');
  if (!digits) return null;
  const typer = new AsYouType();
  typer.input(`+${digits}`);
  const code = typer.getCallingCode();
  if (!code) return null;
  const national = digits.slice(code.length).replace(/^0+/, '');
  const sharing = (mobileMetadata.country_calling_codes as Record<string, string[]>)[code] ?? [];
  // Aynı kodu paylaşan ülkelerde (ör. +44 GB/GG/JE, +7 RU/KZ) önce ana ülke ve seçili ülke denenir.
  const preferred = [sharing[0], fallback].filter((c): c is CountryCode => isPhoneCountry(c) && sharing.includes(c));
  const country =
    preferred.find((c) => isValidPhoneNumber(national, c)) ??
    typer.getCountry() ??
    preferred[0] ??
    fallback;
  return { country, national: cleanNational(national, country) };
}

/** Ülkeye göre biçimlendirilmiş ulusal kısım. Türkiye: `534 968 5687`. */
export function formatNational(country: CountryCode, national: string): string {
  const digits = national.replace(/\D/g, '');
  if (!digits) return '';
  if (country === 'TR') {
    return [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6, 10)].filter(Boolean).join(' ');
  }
  // Biçim kuralları ulusal önekle (ör. 0) tetiklenir: önekle biçimleyip öneki geri çıkarıyoruz.
  metadata.selectNumberingPlan(country);
  const prefix = (metadata.numberingPlan as unknown as { nationalPrefix(): string | undefined }).nationalPrefix() ?? '';
  const formatted = new AsYouType(country).input(`${prefix}${digits}`).trim();
  if (prefix && formatted.startsWith(prefix)) {
    const rest = formatted.slice(prefix.length).replace(/^[\s-]+/, '');
    if (rest.replace(/\D/g, '') === digits) return rest;
  }
  return formatted.replace(/\D/g, '') === digits ? formatted : digits;
}

/** Tam gösterim: `+90 534 968 5687`. */
export function formatPhone(country: CountryCode, national: string): string {
  const body = formatNational(country, national);
  return body ? `+${getCountryCallingCode(country)} ${body}` : `+${getCountryCallingCode(country)}`;
}

/** Kayıtlı E.164 (veya eski `5xxxxxxxxx` biçimli) değeri okunur metne çevirir. */
export function formatStoredPhone(stored: string | null | undefined): string {
  const split = splitStoredPhone(stored);
  return split.national ? formatPhone(split.country, split.national) : (stored ?? '');
}

/** Ülke + ulusal numara için kesin kontrol. */
export function checkPhone(country: CountryCode, nationalRaw: string): PhoneCheck {
  const national = nationalRaw.replace(/\D/g, '').replace(/^0+/, '');
  if (!national) return { ok: false, reason: 'required', country };
  const lengths = mobileLengths(country);
  if (national.length > lengths[lengths.length - 1]!) return { ok: false, reason: 'too_long', country };
  if (!lengths.includes(national.length)) {
    return { ok: false, reason: national.length < lengths[0]! ? 'too_short' : 'invalid', country };
  }
  if (!isValidPhoneNumber(national, country)) return { ok: false, reason: 'invalid', country };
  const parsed = parsePhoneNumberFromString(national, country);
  if (!parsed) return { ok: false, reason: 'invalid', country };
  return { ok: true, e164: parsed.number, country, national: parsed.nationalNumber };
}

/**
 * Sunucu tarafı: serbest biçimli bir değeri E.164'e çevirir. `+44…` / `0044…` ülkeyi belirler;
 * aksi halde `defaultCountry` (Türkiye) kabul edilir, böylece `0534…` ve `534…` da çalışır.
 */
export function normalizePhone(raw: string | null | undefined, defaultCountry: CountryCode = DEFAULT_PHONE_COUNTRY): PhoneCheck {
  const value = (raw ?? '').trim();
  if (!value) return { ok: false, reason: 'required', country: null };
  if (/[^\d\s()+.\-]/.test(value)) return { ok: false, reason: 'invalid', country: null };
  const international = splitInternational(value, defaultCountry);
  if (international) {
    const rawNational = value.replace(/^00/, '+').replace(/\D/g, '').slice(callingCode(international.country).length).replace(/^0+/, '');
    return checkPhone(international.country, rawNational);
  }
  const digits = value.replace(/\D/g, '');
  // Eski kayıtlar: `905xxxxxxxxx` (12 hane, + olmadan)
  if (defaultCountry === 'TR' && digits.length === 12 && digits.startsWith('90')) return checkPhone('TR', digits.slice(2));
  return checkPhone(defaultCountry, digits);
}

/** Düzenleme formları için kayıtlı değeri ülke + ulusal kısma ayırır. */
export function splitStoredPhone(stored: string | null | undefined): { country: CountryCode; national: string } {
  const value = (stored ?? '').trim();
  if (!value) return { country: DEFAULT_PHONE_COUNTRY, national: '' };
  const normalized = normalizePhone(value);
  if (normalized.ok) return { country: normalized.country, national: normalized.national };
  const international = splitInternational(value);
  if (international) return international;
  return { country: DEFAULT_PHONE_COUNTRY, national: cleanNational(value, DEFAULT_PHONE_COUNTRY) };
}

/* ---------- Ülke listesi ---------- */

export type CountryOption = { code: CountryCode; name: string; dial: string; flag: string };

export function flagEmoji(country: string): string {
  return country
    .toUpperCase()
    .replace(/[A-Z]/g, (ch) => String.fromCodePoint(0x1f1e6 + ch.charCodeAt(0) - 65));
}

const optionsCache = new Map<string, CountryOption[]>();

/** Ülke seçici: Türkiye en üstte, sonra seçili dilde alfabetik. */
export function countryOptions(locale: string = 'tr'): CountryOption[] {
  const cached = optionsCache.get(locale);
  if (cached) return cached;
  let names: Intl.DisplayNames | null = null;
  try {
    names = new Intl.DisplayNames([locale], { type: 'region' });
  } catch {
    names = null;
  }
  const collator = new Intl.Collator(locale);
  const all = getCountries().map((code) => ({
    code,
    name: names?.of(code) ?? code,
    dial: getCountryCallingCode(code),
    flag: flagEmoji(code),
  }));
  const first = all.filter((c) => c.code === DEFAULT_PHONE_COUNTRY);
  const rest = all.filter((c) => c.code !== DEFAULT_PHONE_COUNTRY).sort((a, b) => collator.compare(a.name, b.name));
  const result = [...first, ...rest];
  optionsCache.set(locale, result);
  return result;
}

/* ---------- Metinler ---------- */

export function phoneProblemText(reason: PhoneProblem, country: CountryCode | null, locale: 'tr' | 'en' = 'tr'): string {
  const lengths = country ? mobileLengths(country) : [];
  const expected = lengths.length ? lengths.join(locale === 'tr' ? ' veya ' : ' or ') : '';
  const dial = country ? `+${getCountryCallingCode(country)}` : '';
  if (locale === 'en') {
    switch (reason) {
      case 'required':
        return 'Phone number is required.';
      case 'too_short':
        return `Too few digits. ${dial} mobile numbers have ${expected} digits.`;
      case 'too_long':
        return `Too many digits. ${dial} mobile numbers have ${expected} digits.`;
      default:
        return country === 'TR'
          ? 'Enter a Turkish mobile number starting with 5 (e.g. 534 968 5687).'
          : `This doesn't look like a valid ${dial} mobile number.`;
    }
  }
  switch (reason) {
    case 'required':
      return 'Telefon numarası gerekli.';
    case 'too_short':
      return `Eksik hane var. ${dial} cep numaraları ${expected} hanelidir.`;
    case 'too_long':
      return `Fazla hane var. ${dial} cep numaraları ${expected} hanelidir.`;
    default:
      return country === 'TR'
        ? '5 ile başlayan bir cep numarası gir (ör. 534 968 5687).'
        : `Bu, geçerli bir ${dial} cep numarasına benzemiyor.`;
  }
}
