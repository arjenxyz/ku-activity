/** E-postalardaki tarih/para biçimleri. Saat dilimi her zaman Europe/Istanbul. */
export const EMAIL_TIME_ZONE = 'Europe/Istanbul';

function parts(iso: string) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "14 Aralık 2026 Pazartesi" */
export function formatDate(iso: string): string {
  const date = parts(iso);
  if (!date) return '';
  return new Intl.DateTimeFormat('tr-TR', {
    timeZone: EMAIL_TIME_ZONE,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    weekday: 'long',
  }).format(date);
}

/** "18.30" (Türkçe yazımda saat ile dakika arasında nokta kullanılır) */
export function formatTime(iso: string): string {
  const date = parts(iso);
  if (!date) return '';
  return new Intl.DateTimeFormat('tr-TR', {
    timeZone: EMAIL_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
    .format(date)
    .replace(':', '.');
}

function dayKey(date: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: EMAIL_TIME_ZONE }).format(date);
}

/** "bugün", "yarın" ya da "14 Aralık Pazartesi" */
export function relativeDay(iso: string, now: Date = new Date()): string {
  const date = parts(iso);
  if (!date) return '';
  const today = dayKey(now);
  const tomorrow = dayKey(new Date(now.getTime() + 24 * 60 * 60 * 1000));
  const key = dayKey(date);
  if (key === today) return 'bugün';
  if (key === tomorrow) return 'yarın';
  return new Intl.DateTimeFormat('tr-TR', {
    timeZone: EMAIL_TIME_ZONE,
    day: 'numeric',
    month: 'long',
    weekday: 'long',
  }).format(date);
}

/** "14 Aralık 2026 Pazartesi · 10.00 – 18.00" (bitiş başka gündeyse tarihiyle) */
export function formatRange(startIso: string, endIso?: string | null): string {
  const start = parts(startIso);
  if (!start) return '';
  const head = `${formatDate(startIso)} · ${formatTime(startIso)}`;
  const end = endIso ? parts(endIso) : null;
  if (!end || end.getTime() <= start.getTime()) return head;
  if (dayKey(end) === dayKey(start)) return `${head} – ${formatTime(endIso!)}`;
  return `${head} – ${formatDate(endIso!)} · ${formatTime(endIso!)}`;
}

/** "₺1.250,00" → kuruş yoksa "₺1.250" */
export function formatMoney(amount: number | string | null | undefined): string {
  const value = typeof amount === 'string' ? Number(amount) : amount ?? 0;
  if (!Number.isFinite(value)) return '';
  const whole = Number.isInteger(value);
  return new Intl.NumberFormat('tr-TR', {
    style: 'currency',
    currency: 'TRY',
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
