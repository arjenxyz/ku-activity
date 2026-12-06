/** Kayıt / giriş alanlarının satır içi kontrolleri (TR/EN). Sunucu kendi kontrolünü ayrıca yapar. */

type L = 'tr' | 'en';
const pick = (locale: L, tr: string, en: string) => (locale === 'tr' ? tr : en);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function emailProblem(value: string, locale: L = 'tr'): string | null {
  const v = value.trim();
  if (!v) return pick(locale, 'E-posta gerekli.', 'E-mail is required.');
  if (/\s/.test(v)) return pick(locale, 'E-postada boşluk olmamalı.', 'E-mail must not contain spaces.');
  if (!EMAIL_RE.test(v) || v.length > 254) return pick(locale, 'Geçerli bir e-posta adresi gir (ör. ad@ornek.com).', 'Enter a valid e-mail (e.g. name@example.com).');
  return null;
}

const NAME_RE = /^[\p{L}][\p{L}\p{M}' .-]*$/u;

export function nameProblem(value: string, kind: 'first' | 'last', locale: L = 'tr'): string | null {
  const v = value.trim().replace(/\s+/g, ' ');
  const label = kind === 'first' ? pick(locale, 'Ad', 'First name') : pick(locale, 'Soyad', 'Last name');
  if (!v) return pick(locale, `${label} gerekli.`, `${label} is required.`);
  if (v.length < 2) return pick(locale, `${label} en az 2 harf olmalı.`, `${label} needs at least 2 letters.`);
  if (v.length > 40) return pick(locale, `${label} çok uzun.`, `${label} is too long.`);
  if (!NAME_RE.test(v)) return pick(locale, `${label} yalnızca harf içermeli.`, `${label} can only contain letters.`);
  return null;
}

/** "ayşe nur" → "Ayşe Nur" (Türkçe büyük harf kurallarıyla). */
export function tidyName(value: string, locale: L = 'tr'): string {
  const tag = locale === 'tr' ? 'tr-TR' : 'en';
  return value
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((w) => (w ? w.charAt(0).toLocaleUpperCase(tag) + w.slice(1) : w))
    .join(' ');
}

/** Öğrenci numaraları okuldan okula değişir: harf, rakam ve - / . kabul edilir, 3–32 karakter. */
export const STUDENT_NO_MAX = 32;
export const STUDENT_NO_RE = /^[A-Za-z0-9][A-Za-z0-9./-]{1,30}[A-Za-z0-9]$/;

/** Boşlukları atar, harfleri büyütür: " ab 12-34 " → "AB12-34". */
export function normalizeStudentNo(value: string): string {
  return value.replace(/\s+/g, '').toUpperCase().slice(0, STUDENT_NO_MAX);
}

export function studentNoProblem(value: string, locale: L = 'tr'): string | null {
  const v = normalizeStudentNo(value);
  if (!v) return pick(locale, 'Öğrenci numarası gerekli.', 'Student number is required.');
  if (v.length < 3) return pick(locale, 'Öğrenci numarası çok kısa.', 'Student number is too short.');
  if (!STUDENT_NO_RE.test(v)) {
    return pick(locale, 'Öğrenci numarasında yalnızca harf, rakam ve - / . olabilir.', 'Student number can only contain letters, digits and - / .');
  }
  return null;
}

export type Strength = { score: 0 | 1 | 2 | 3; label: string; hint: string | null };

export function passwordStrength(value: string, locale: L = 'tr'): Strength {
  const classes = [/[a-zçğıöşü]/, /[A-ZÇĞİÖŞÜ]/, /\d/, /[^\p{L}\d]/u].filter((re) => re.test(value)).length;
  let score: 0 | 1 | 2 | 3 = 0;
  if (value.length >= 8 && classes >= 2) score = 1;
  if (value.length >= 10 && classes >= 3) score = 2;
  if (value.length >= 12 && classes >= 3) score = 3;
  if (/^(.)\1+$/.test(value) || /^(12345678|password|sifre123|qwerty)/i.test(value)) score = 0;
  const labels: Record<L, string[]> = {
    tr: ['Zayıf', 'Orta', 'İyi', 'Güçlü'],
    en: ['Weak', 'Fair', 'Good', 'Strong'],
  };
  let hint: string | null = null;
  if (value.length < 8) hint = pick(locale, `En az 8 karakter (${value.length}/8).`, `At least 8 characters (${value.length}/8).`);
  else if (classes < 3) hint = pick(locale, 'Büyük harf, rakam veya sembol ekle.', 'Add an uppercase letter, a number or a symbol.');
  else if (score < 3) hint = pick(locale, 'Daha uzun bir şifre daha güvenli.', 'A longer password is safer.');
  return { score, label: labels[locale][score]!, hint };
}

export function newPasswordProblem(value: string, locale: L = 'tr'): string | null {
  if (value.length < 8) return pick(locale, 'Şifre en az 8 karakter olmalı.', 'Password must be at least 8 characters.');
  if (passwordStrength(value, locale).score === 0) return pick(locale, 'Şifre çok zayıf; harf ve rakam karıştır.', 'Password is too weak; mix letters and numbers.');
  return null;
}
