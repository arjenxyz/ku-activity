/**
 * Kayıt (signup) kuralları: istemci formu ve `POST /api/auth/signup` aynı fonksiyonları kullanır,
 * böylece tarayıcıdaki kontrol atlansa bile sunucu aynı kuralı uygular.
 */
import {
  emailProblem,
  nameProblem,
  normalizeStudentNo,
  studentNoProblem,
  tidyName,
} from '@/lib/auth/field-checks';
import { classOptions, DEPARTMENT_CHOICES, OTHER_DEPARTMENT } from '@/lib/faculty';
import { normalizePhone, phoneProblemText } from '@/lib/phone';
import { LEGAL_VERSION } from '@/lib/legal/version';

type L = 'tr' | 'en';
const pick = (locale: L, tr: string, en: string) => (locale === 'tr' ? tr : en);

export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 72; // bcrypt üst sınırı

/** En az 10 karakter, en az bir harf ve bir rakam. */
export function signupPasswordProblem(value: string, locale: L = 'tr'): string | null {
  if (value.length < PASSWORD_MIN) {
    return pick(locale, `Şifre en az ${PASSWORD_MIN} karakter olmalı.`, `Password must be at least ${PASSWORD_MIN} characters.`);
  }
  if (value.length > PASSWORD_MAX) return pick(locale, 'Şifre çok uzun.', 'Password is too long.');
  if (!/\p{L}/u.test(value) || !/\d/.test(value)) {
    return pick(locale, 'Şifrede en az bir harf ve bir rakam olmalı.', 'Password needs at least one letter and one digit.');
  }
  return null;
}

/** `ALLOWED_EMAIL_DOMAINS` (virgüllü, ör. `ornek.edu.tr,ogr.ornek.edu.tr`). Boşsa her alan adı kabul edilir. */
export function allowedEmailDomains(env: NodeJS.ProcessEnv = process.env): string[] {
  return (env.ALLOWED_EMAIL_DOMAINS ?? '')
    .split(',')
    .map((item) => item.trim().toLowerCase().replace(/^@/, ''))
    .filter(Boolean);
}

export function emailDomainAllowed(email: string, domains: string[]): boolean {
  if (domains.length === 0) return true;
  const domain = email.trim().toLowerCase().split('@')[1] ?? '';
  return domains.includes(domain);
}

export type SignupInput = {
  firstName?: unknown;
  lastName?: unknown;
  email?: unknown;
  password?: unknown;
  studentNo?: unknown;
  department?: unknown;
  otherDepartment?: unknown;
  classYear?: unknown;
  phone?: unknown;
  /** "Aydınlatma Metni'ni okudum" kutusu (rıza değil, bilgilendirme kaydı). */
  kvkkConsent?: unknown;
  /** "Kullanım Koşulları'nı kabul ediyorum" kutusu. */
  termsAccepted?: unknown;
  locale?: unknown;
};

export type SignupField =
  | 'firstName'
  | 'lastName'
  | 'email'
  | 'password'
  | 'studentNo'
  | 'department'
  | 'otherDepartment'
  | 'classYear'
  | 'phone'
  | 'kvkkConsent'
  | 'termsAccepted';

export type ValidSignup = {
  email: string;
  password: string;
  fullName: string;
  studentNo: string;
  department: string;
  classYear: string;
  /** E.164 veya null (telefon isteğe bağlı). */
  phone: string | null;
  locale: L;
};

const str = (value: unknown) => (typeof value === 'string' ? value : '');

export function validateSignup(
  input: SignupInput,
  options: { allowedDomains?: string[] } = {},
): { ok: true; data: ValidSignup } | { ok: false; field: SignupField; error: string } {
  const locale: L = input.locale === 'en' ? 'en' : 'tr';
  const fail = (field: SignupField, error: string) => ({ ok: false as const, field, error });

  const firstRaw = str(input.firstName);
  const lastRaw = str(input.lastName);
  const first = nameProblem(firstRaw, 'first', locale);
  if (first) return fail('firstName', first);
  const last = nameProblem(lastRaw, 'last', locale);
  if (last) return fail('lastName', last);

  const email = str(input.email).trim().toLowerCase();
  const mail = emailProblem(email, locale);
  if (mail) return fail('email', mail);
  if (!emailDomainAllowed(email, options.allowedDomains ?? [])) {
    return fail('email', pick(locale, 'Bu e-posta alan adıyla kayıt olunamaz.', 'Sign-up is not open for this e-mail domain.'));
  }

  const password = str(input.password);
  const pw = signupPasswordProblem(password, locale);
  if (pw) return fail('password', pw);

  const studentNo = normalizeStudentNo(str(input.studentNo));
  const sn = studentNoProblem(studentNo, locale);
  if (sn) return fail('studentNo', sn);

  const departmentChoice = str(input.department).trim();
  let department = departmentChoice;
  if (!departmentChoice) return fail('department', pick(locale, 'Bölüm seç.', 'Choose a department.'));
  if (departmentChoice === OTHER_DEPARTMENT) {
    const other = str(input.otherDepartment).trim().replace(/\s+/g, ' ');
    if (other.length < 2) return fail('otherDepartment', pick(locale, 'Bölüm adını yaz.', 'Type your department.'));
    if (other.length > 80) return fail('otherDepartment', pick(locale, 'Bölüm adı çok uzun.', 'Department name is too long.'));
    department = other;
  } else if (!DEPARTMENT_CHOICES.some((item) => item.value === departmentChoice)) {
    return fail('department', pick(locale, 'Geçersiz bölüm.', 'Invalid department.'));
  }

  const classYear = str(input.classYear).trim();
  if (!classOptions(departmentChoice).some((item) => item.value === classYear)) {
    return fail('classYear', pick(locale, 'Sınıf seç.', 'Choose a year.'));
  }

  let phone: string | null = null;
  const phoneRaw = str(input.phone).trim();
  if (phoneRaw) {
    const check = normalizePhone(phoneRaw);
    if (!check.ok) return fail('phone', phoneProblemText(check.reason, check.country ?? 'TR', locale));
    phone = check.e164;
  }

  if (input.kvkkConsent !== true) {
    return fail('kvkkConsent', pick(locale, "Devam etmek için Aydınlatma Metni'ni okuduğunu işaretle.", 'Confirm that you have read the privacy notice to continue.'));
  }
  if (input.termsAccepted !== true) {
    return fail('termsAccepted', pick(locale, "Devam etmek için Kullanım Koşulları'nı kabul etmelisin.", 'You must accept the Terms of Use to continue.'));
  }

  return {
    ok: true,
    data: {
      email,
      password,
      fullName: `${tidyName(firstRaw, locale)} ${tidyName(lastRaw, locale)}`,
      studentNo,
      department,
      classYear,
      phone,
      locale,
    },
  };
}

/**
 * Aydınlatma Metni'nin sürümü (metnin tarihi). Varsayılan, sitede yayımlanan metnin sürümüdür
 * (src/lib/legal/version.ts); KVKK_CONSENT_VERSION ortam değişkeni yalnızca acil durumda geçersiz kılar.
 */
export const DEFAULT_KVKK_CONSENT_VERSION = LEGAL_VERSION;

export function kvkkConsentVersion(env: NodeJS.ProcessEnv = process.env): string {
  return env.KVKK_CONSENT_VERSION?.trim() || DEFAULT_KVKK_CONSENT_VERSION;
}

/**
 * `auth.signUp` için `options.data`. Yalnızca bu alanlar gider; istekteki `role` gibi ek alanlar
 * hiç kopyalanmaz (veritabanı tetikleyicisi zaten rolü her zaman `student` yapar).
 */
export function signupMetadata(data: ValidSignup, env: NodeJS.ProcessEnv = process.env) {
  return {
    full_name: data.fullName,
    student_no: data.studentNo,
    department: data.department,
    class_year: data.classYear,
    phone: data.phone ?? '',
    kvkk_consent_version: kvkkConsentVersion(env),
    // Kullanım Koşulları kabulü: auth.users.raw_user_meta_data içinde sürüm + zaman olarak saklanır.
    terms_version: LEGAL_VERSION,
    terms_accepted_at: new Date().toISOString(),
    locale: data.locale,
  };
}

/** Uygulamanın kök adresi: NEXT_PUBLIC_APP_URL, yoksa isteğin geldiği origin. */
export function appOrigin(request: Request, env: NodeJS.ProcessEnv = process.env): string {
  const configured = env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\//.test(configured)) return configured;
  return new URL(request.url).origin;
}

/** Yalnızca site içi yollar (`/x`), `//evil.com` veya mutlak URL değil. */
export function safeNextPath(value: string | null | undefined, fallback = '/'): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback;
  return value;
}
