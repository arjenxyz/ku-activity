/**
 * Kullanıcıya gösterilen hata metinleri: Supabase Auth / PostgREST hatalarını ve API hata
 * kodlarını (UNAUTHORIZED, FORBIDDEN…) Türkçe ya da İngilizce okunur cümlelere çevirir.
 * Ham İngilizce teknik mesaj ("Invalid login credentials") arayüze hiç çıkmaz.
 *
 * Dil: Türkçe dışındaki tüm site dillerinde İngilizce metin kullanılır.
 */

export type ErrorLocale = 'tr' | 'en';
type Text = { tr: string; en: string };

const T = {
  invalidCredentials: { tr: 'E-posta veya şifre hatalı.', en: 'Incorrect e-mail or password.' },
  emailNotConfirmed: {
    tr: 'E-posta adresin henüz doğrulanmadı. Gelen kutundaki doğrulama bağlantısına tıkla.',
    en: "Your e-mail address isn't confirmed yet. Click the confirmation link in your inbox.",
  },
  userExists: { tr: 'Bu e-posta adresiyle zaten bir hesap var.', en: 'An account with this e-mail already exists.' },
  weakPassword: {
    tr: 'Şifre çok zayıf. En az 8 karakter kullan; harf ve rakam karıştır.',
    en: 'Password is too weak. Use at least 8 characters with letters and numbers.',
  },
  samePassword: { tr: 'Yeni şifre eskisinden farklı olmalı.', en: 'The new password must differ from the old one.' },
  rateLimit: {
    tr: 'Çok fazla deneme yapıldı. Lütfen biraz bekleyip tekrar dene.',
    en: 'Too many attempts. Please wait a moment and try again.',
  },
  emailInvalid: { tr: 'Geçerli bir e-posta adresi gir.', en: 'Enter a valid e-mail address.' },
  signupDisabled: { tr: 'Yeni kayıtlar şu an kapalı.', en: 'New sign-ups are currently closed.' },
  userNotFound: { tr: 'Bu e-postayla kayıtlı bir hesap bulunamadı.', en: 'No account found for this e-mail.' },
  linkExpired: {
    tr: 'Bağlantının süresi dolmuş veya daha önce kullanılmış. Yeni bir bağlantı iste.',
    en: 'This link has expired or was already used. Request a new one.',
  },
  sessionExpired: { tr: 'Oturumun sona erdi. Lütfen yeniden giriş yap.', en: 'Your session has expired. Please sign in again.' },
  banned: { tr: 'Bu hesap erişime kapatılmış.', en: 'This account has been blocked.' },
  network: {
    tr: 'Sunucuya ulaşılamadı. İnternet bağlantını kontrol edip tekrar dene.',
    en: "Couldn't reach the server. Check your connection and try again.",
  },
  forbidden: { tr: 'Bu işlem için yetkin yok.', en: "You don't have permission to do this." },
  notFound: { tr: 'Aradığın kayıt bulunamadı.', en: 'The record could not be found.' },
  unavailable: {
    tr: 'Hizmet şu an kullanılamıyor. Biraz sonra tekrar dene.',
    en: 'The service is unavailable right now. Try again shortly.',
  },
  invalidInput: { tr: 'Girdiğin bilgileri kontrol et.', en: 'Please check the information you entered.' },
  duplicate: { tr: 'Bu kayıt zaten var.', en: 'This record already exists.' },
  server: { tr: 'Bir sorun oluştu. Lütfen tekrar dene.', en: 'Something went wrong. Please try again.' },
} satisfies Record<string, Text>;

/** Supabase Auth `code` alanı → metin (https://supabase.com/docs/guides/auth/debugging/error-codes) */
const AUTH_CODES: Record<string, Text> = {
  invalid_credentials: T.invalidCredentials,
  email_not_confirmed: T.emailNotConfirmed,
  phone_not_confirmed: T.emailNotConfirmed,
  user_already_exists: T.userExists,
  email_exists: T.userExists,
  identity_already_exists: T.userExists,
  weak_password: T.weakPassword,
  same_password: T.samePassword,
  over_request_rate_limit: T.rateLimit,
  over_email_send_rate_limit: T.rateLimit,
  over_sms_send_rate_limit: T.rateLimit,
  email_address_invalid: T.emailInvalid,
  email_address_not_authorized: T.emailInvalid,
  validation_failed: T.invalidInput,
  signup_disabled: T.signupDisabled,
  email_provider_disabled: T.signupDisabled,
  user_not_found: T.userNotFound,
  otp_expired: T.linkExpired,
  flow_state_expired: T.linkExpired,
  flow_state_not_found: T.linkExpired,
  bad_jwt: T.sessionExpired,
  session_expired: T.sessionExpired,
  session_not_found: T.sessionExpired,
  refresh_token_not_found: T.sessionExpired,
  refresh_token_already_used: T.sessionExpired,
  reauthentication_needed: T.sessionExpired,
  user_banned: T.banned,
  insufficient_aal: T.forbidden,
  unexpected_failure: T.server,
};

/** Bu projenin API'lerinin döndürdüğü kodlar */
const API_CODES: Record<string, Text> = {
  UNAUTHORIZED: T.sessionExpired,
  FORBIDDEN: T.forbidden,
  NOT_FOUND: T.notFound,
  UNAVAILABLE: T.unavailable,
  NOT_CONFIGURED: T.unavailable,
  RATE_LIMITED: T.rateLimit,
  INVALID_INPUT: T.invalidInput,
  INVALID_LINK: T.linkExpired,
  // RPC hata kodları (supabase/README.md; sunucuda src/lib/data/errors.ts kullanır)
  REGISTRATION_CLOSED: { tr: 'Kayıt kapalı.', en: 'Registration is closed.' },
  EVENT_FULL: { tr: 'Etkinlik kontenjanı dolu.', en: 'This event is full.' },
  ALREADY_REGISTERED: { tr: 'Bu etkinliğe zaten kayıtlısın.', en: "You're already registered for this event." },
  DAY_REQUIRED: { tr: 'Gün seçmelisin.', en: 'Please choose a day.' },
  INVALID_DAY: { tr: 'Geçersiz gün seçimi.', en: 'Invalid day selection.' },
  INVALID_ACTIVITY: { tr: 'Geçersiz aktivite seçimi.', en: 'Invalid activity selection.' },
  DEADLINE_PASSED: {
    tr: 'Kayıt son tarihi geçti; iptal için yöneticiye başvur.',
    en: 'The deadline has passed; contact an admin to cancel.',
  },
  WRONG_EVENT: { tr: 'Bu kod bu etkinliğe ait değil.', en: "This code doesn't belong to this event." },
  REGISTRATION_CANCELLED: { tr: 'Kayıt iptal edilmiş.', en: 'This registration was cancelled.' },
  FEE_NOT_CLEARED: { tr: 'Ücret onayı olmadan giriş yapılamaz.', en: "Entry isn't allowed until the fee is confirmed." },
  IN_USE: {
    tr: 'Bu gün/aktivite/kart kayıtlarda kullanılıyor, silinemez.',
    en: "This day, activity or card is in use and can't be deleted.",
  },
  CLAIM_OPEN: { tr: 'Zaten incelemede bir dekont var.', en: 'A receipt is already under review.' },
  ALREADY_REVIEWED: { tr: 'Talep zaten sonuçlanmış.', en: 'This request has already been reviewed.' },
  DISCLAIMER_REQUIRED: {
    tr: 'Onay için sorumluluk metnini kabul etmelisiniz.',
    en: 'You must accept the disclaimer to approve.',
  },
  NOTE_REQUIRED: { tr: 'Red nedeni yazmalısınız.', en: 'Please enter a reason for rejection.' },
  ALREADY_PAID: { tr: 'Ödeme zaten tamamlanmış.', en: 'Payment is already complete.' },
  TOKEN_USED: { tr: 'Bu QR zaten kullanıldı.', en: 'This QR code was already used.' },
  TOKEN_EXPIRED: { tr: 'QR süresi dolmuş.', en: 'This QR code has expired.' },
  SAME_PERSON: { tr: 'Aynı yetkiliye devredilemez.', en: "You can't hand over to the same person." },
  HAS_PAYMENTS: {
    tr: 'Ödeme alınmış etkinlik silinemez; arşivleyebilirsin.',
    en: "An event with payments can't be deleted; archive it instead.",
  },
  FEE_LOCKED: {
    tr: 'Kayıt alınmış bir etkinliğin ücreti değiştirilemez.',
    en: "The fee can't change once the event has registrations.",
  },
  PAYMENT_LOCKED: {
    tr: 'Ödemesi olan kayıt yalnızca yönetici tarafından iptal edilebilir.',
    en: 'A registration with a payment can only be cancelled by an admin.',
  },
  ACTIVE_EVENT_LIMIT: {
    tr: 'Yeni bir etkinlik oluşturmadan önce mevcut etkinliğini tamamlamalı veya iptal etmelisin.',
    en: 'Finish or cancel your current event before creating another one.',
  },
  INVALID_STAFF: {
    tr: 'Yalnızca onaylı etkinlik görevlileri atanabilir.',
    en: 'Only approved event staff can be assigned.',
  },
  ALREADY_ASSIGNED: {
    tr: 'Bu görevli etkinlik ekibine zaten atanmış.',
    en: 'This staff member is already assigned to the event.',
  },
};

/** Bir API / RPC hata kodunun metni (bilinmiyorsa null). Sunucu tarafı da bunu kullanır. */
export function apiCodeMessage(code: string, locale: ErrorLocale = 'tr'): string | null {
  return Object.prototype.hasOwnProperty.call(API_CODES, code) ? API_CODES[code][locale] : null;
}

/** PostgREST / Postgres kodları */
const DB_CODES: Record<string, Text> = {
  '42501': T.forbidden, // RLS / permission denied
  '23505': T.duplicate,
  '23503': T.invalidInput,
  '23514': T.invalidInput,
  '22P02': T.invalidInput,
  PGRST301: T.sessionExpired,
};

/** Kod gelmediğinde (eski sürümler, ağ hataları) mesaj metniyle eşleşme */
const MESSAGE_PATTERNS: Array<[RegExp, Text]> = [
  [/invalid login credentials/i, T.invalidCredentials],
  [/email not confirmed/i, T.emailNotConfirmed],
  [/user already registered|already been registered/i, T.userExists],
  [/password should (be|contain)|weak password/i, T.weakPassword],
  [/should be different from the old password/i, T.samePassword],
  [/rate limit|too many requests|for security purposes, you can only request/i, T.rateLimit],
  [/unable to validate email address|invalid email|email address .* is invalid/i, T.emailInvalid],
  [/signups? not allowed|signup is disabled/i, T.signupDisabled],
  [/user not found/i, T.userNotFound],
  [/(token|link|otp) (has )?(expired|is invalid)|email link is invalid/i, T.linkExpired],
  [/jwt expired|invalid jwt|auth session missing|refresh token/i, T.sessionExpired],
  [/row-level security|permission denied/i, T.forbidden],
  [/duplicate key value/i, T.duplicate],
  [/failed to fetch|networkerror|network request failed|load failed|fetch failed|authretryablefetcherror/i, T.network],
];

export function toErrorLocale(locale: string | null | undefined): ErrorLocale {
  return locale && locale.toLowerCase().startsWith('tr') ? 'tr' : 'en';
}

/** Tarayıcıda sitenin seçili dili (LocaleProvider <html lang> değerini günceller). */
export function currentErrorLocale(): ErrorLocale {
  if (typeof document === 'undefined') return 'tr';
  return toErrorLocale(document.documentElement.lang || 'tr');
}

function fields(input: unknown): { code: string | null; message: string | null; status: number | null; name: string | null } {
  if (typeof input === 'string') return { code: null, message: input, status: null, name: null };
  if (!input || typeof input !== 'object') return { code: null, message: null, status: null, name: null };
  const o = input as Record<string, unknown>;
  return {
    code: typeof o.code === 'string' ? o.code : typeof o.code === 'number' ? String(o.code) : null,
    message: typeof o.message === 'string' ? o.message : typeof o.error === 'string' ? o.error : null,
    status: typeof o.status === 'number' ? o.status : null,
    name: typeof o.name === 'string' ? o.name : null,
  };
}

function lookup(input: unknown): Text | null {
  const { code, message, status, name } = fields(input);
  if (code && AUTH_CODES[code]) return AUTH_CODES[code];
  if (code && DB_CODES[code]) return DB_CODES[code];
  // Veri katmanı yanıtı `{ error, code }`: kod varsa seçili dildeki metin kullanılır.
  if (code && Object.prototype.hasOwnProperty.call(API_CODES, code)) return API_CODES[code];
  if (message && API_CODES[message.trim()]) return API_CODES[message.trim()];
  if (name === 'AuthRetryableFetchError') return T.network;
  if (message) {
    for (const [pattern, text] of MESSAGE_PATTERNS) if (pattern.test(message)) return text;
  }
  if (status === 429) return T.rateLimit;
  return null;
}

/** Türkçe karakter içeriyorsa veya yaygın Türkçe kelimeler varsa metin zaten Türkçe kabul edilir. */
function looksTurkish(message: string): boolean {
  return /[çğıöşüÇĞİÖŞÜ]/.test(message) || /\b(ve|bir|için|değil|yok|hata|lütfen|kayıt|şifre)\b/i.test(message);
}

/** Teknik İngilizce mesajlarda sık geçen kelimeler */
function looksEnglish(message: string): boolean {
  return /\b(the|is|are|was|not|no|failed|failure|error|invalid|could|cannot|can't|unable|to|of|for|with|required|missing|unexpected|server|request|configuration|denied|exceeded|unknown)\b/i.test(message);
}

/**
 * Herhangi bir hatayı kullanıcıya gösterilecek metne çevirir.
 * - Bilinen Supabase / API / veritabanı hataları → seçili dilde metin
 * - Projenin kendi Türkçe mesajları → olduğu gibi (Türkçe sitede)
 * - Tanınmayan İngilizce / teknik mesajlar → `fallback` veya genel "bir sorun oluştu"
 */
export function userErrorMessage(
  input: unknown,
  fallback?: string | Text | null,
  locale: ErrorLocale = currentErrorLocale()
): string {
  const mapped = lookup(input);
  if (mapped) return mapped[locale];

  const { message } = fields(input);
  const fb = typeof fallback === 'string' ? fallback : fallback ? fallback[locale] : T.server[locale];
  if (!message || !message.trim()) return fb;
  const text = message.trim();
  // Kod biçimindeki (BÜYÜK_HARF) bilinmeyen değerler ve teknik İngilizce asla gösterilmez.
  if (/^[A-Z0-9_]+$/.test(text)) return fb;
  if (locale === 'tr') return looksTurkish(text) || !looksEnglish(text) ? text : fb;
  return looksTurkish(text) ? fb : text;
}
