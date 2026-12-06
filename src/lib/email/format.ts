/** E-postalardaki tarih/para biçimleri. Saat dilimi her zaman Europe/Istanbul. */
export const EMAIL_TIME_ZONE = 'Europe/Istanbul';

/** E-posta dili. Türkçe dışındaki her site dili İngilizce e-posta alır. */
export type EmailLocale = 'tr' | 'en';

export function toEmailLocale(value: unknown): EmailLocale {
  return value === 'en' ? 'en' : 'tr';
}

const INTL: Record<EmailLocale, string> = { tr: 'tr-TR', en: 'en-GB' };

function parts(iso: string) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** tr: "17 Nisan 2027 Cumartesi" · en: "Saturday, 17 April 2027" */
export function formatDate(iso: string, locale: EmailLocale = 'tr'): string {
  const date = parts(iso);
  if (!date) return '';
  return new Intl.DateTimeFormat(INTL[locale], {
    timeZone: EMAIL_TIME_ZONE,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    weekday: 'long',
  }).format(date);
}

/** tr: "18.30" (Türkçe yazımda nokta) · en: "18:30" */
export function formatTime(iso: string, locale: EmailLocale = 'tr'): string {
  const date = parts(iso);
  if (!date) return '';
  const value = new Intl.DateTimeFormat('en-GB', {
    timeZone: EMAIL_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
  return locale === 'tr' ? value.replace(':', '.') : value;
}

function dayKey(date: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: EMAIL_TIME_ZONE }).format(date);
}

/** tr: "bugün" / "yarın" / "20 Nisan Salı" · en: "today" / "tomorrow" / "Tuesday, 20 April" */
export function relativeDay(iso: string, now: Date = new Date(), locale: EmailLocale = 'tr'): string {
  const date = parts(iso);
  if (!date) return '';
  const today = dayKey(now);
  const tomorrow = dayKey(new Date(now.getTime() + 24 * 60 * 60 * 1000));
  const key = dayKey(date);
  if (key === today) return locale === 'tr' ? 'bugün' : 'today';
  if (key === tomorrow) return locale === 'tr' ? 'yarın' : 'tomorrow';
  return new Intl.DateTimeFormat(INTL[locale], {
    timeZone: EMAIL_TIME_ZONE,
    day: 'numeric',
    month: 'long',
    weekday: 'long',
  }).format(date);
}

/** "17 Nisan 2027 Cumartesi · 10.00 – 18.00" (bitiş başka gündeyse tarihiyle) */
export function formatRange(startIso: string, endIso?: string | null, locale: EmailLocale = 'tr'): string {
  const start = parts(startIso);
  if (!start) return '';
  const head = `${formatDate(startIso, locale)} · ${formatTime(startIso, locale)}`;
  const end = endIso ? parts(endIso) : null;
  if (!end || end.getTime() <= start.getTime()) return head;
  if (dayKey(end) === dayKey(start)) return `${head} – ${formatTime(endIso!, locale)}`;
  return `${head} – ${formatDate(endIso!, locale)} · ${formatTime(endIso!, locale)}`;
}

/** tr: "₺1.250" · en: "₺1,250" (kuruş varsa iki hane) */
export function formatMoney(amount: number | string | null | undefined, locale: EmailLocale = 'tr'): string {
  const value = typeof amount === 'string' ? Number(amount) : amount ?? 0;
  if (!Number.isFinite(value)) return '';
  const whole = Number.isInteger(value);
  return new Intl.NumberFormat(INTL[locale], {
    style: 'currency',
    currency: 'TRY',
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value);
}

/** "Ayşe Yılmaz" → "Ayşe"; boşsa null */
export function firstName(fullName: string | null | undefined): string | null {
  const trimmed = (fullName ?? '').trim();
  if (!trimmed || trimmed.includes('@')) return null;
  return trimmed.split(/\s+/)[0];
}

/** IBAN'ı dörtlü gruplar: "TR12 0006 4000 ..." */
export function formatIban(iban: string | null | undefined): string | null {
  const compact = (iban ?? '').replace(/\s+/g, '').toUpperCase();
  if (!compact) return null;
  return compact.replace(/(.{4})/g, '$1 ').trim();
}
