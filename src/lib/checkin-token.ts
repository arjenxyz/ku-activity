import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';

/**
 * QR payload must contain only this random token — never name, student_no, or registration_no.
 * Persist only the hash in `event_registrations.checkin_token_hash`.
 * Encrypted blob is for student re-display only.
 */
export function generateCheckinToken(): { token: string; tokenHash: string; tokenEncrypted: string } {
  const token = randomBytes(32).toString('base64url');
  return {
    token,
    tokenHash: hashCheckinToken(token),
    tokenEncrypted: encryptCheckinToken(token),
  };
}

/** Short typed fallback shown under QR — not PII. */
const MANUAL_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateManualCode(): string {
  const bytes = randomBytes(6);
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += MANUAL_ALPHABET[bytes[i]! % MANUAL_ALPHABET.length];
  }
  return `EMS-${out}`;
}

export function normalizeManualCode(value: string) {
  return value.trim().toUpperCase().replace(/\s+/g, '');
}

export function isManualCheckinCode(value: string) {
  return /^EMS-[A-HJ-NP-Z2-9]{6}$/.test(normalizeManualCode(value));
}

export function hashCheckinToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

/** Minimum length of `CHECKIN_TOKEN_SECRET` (characters). */
export const CHECKIN_SECRET_MIN_LENGTH = 32;

/** Development-only key. Never used when NODE_ENV is `production`. */
const DEV_CHECKIN_SECRET = 'bulusuruz-dev-checkin-secret-not-for-production';

let devWarningShown = false;

/** Thrown when the check-in key is missing or too short in production. */
export class CheckinConfigError extends Error {
  constructor() {
    super(
      `CHECKIN_TOKEN_SECRET eksik veya ${CHECKIN_SECRET_MIN_LENGTH} karakterden kısa. ` +
        'Bir kez üretip (ör. `openssl rand -base64 48`) barındırma sağlayıcısının gizli ayarlarına ekleyin.'
    );
    this.name = 'CheckinConfigError';
  }
}

/**
 * AES key for stored check-in tokens. Production requires `CHECKIN_TOKEN_SECRET` (32+ characters);
 * there is no fallback to another secret. Development uses a fixed key with one warning.
 */
function encryptionKey() {
  const secret = process.env.CHECKIN_TOKEN_SECRET?.trim() ?? '';
  if (process.env.NODE_ENV === 'production') {
    if (secret.length < CHECKIN_SECRET_MIN_LENGTH) throw new CheckinConfigError();
    return createHash('sha256').update(secret).digest();
  }
  if (!secret || secret.length < CHECKIN_SECRET_MIN_LENGTH) {
    if (!devWarningShown) {
      devWarningShown = true;
      console.warn(
        secret
          ? `[checkin] CHECKIN_TOKEN_SECRET ${CHECKIN_SECRET_MIN_LENGTH} karakterden kısa; üretimde hata verir.`
          : '[checkin] CHECKIN_TOKEN_SECRET tanımlı değil; geliştirme anahtarı kullanılıyor.'
      );
    }
    if (!secret) return createHash('sha256').update(DEV_CHECKIN_SECRET).digest();
  }
  return createHash('sha256').update(secret).digest();
}

/**
 * Opaque single-use token for cash and custody QR codes: 32 random bytes (base64url) and its
 * SHA-256 hex hash. Store only the hash.
 */
export function generateOpaqueToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, tokenHash: hashCheckinToken(token) };
}

export function encryptCheckinToken(token: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const enc = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString('base64url');
}

export function decryptCheckinToken(blob: string): string {
  const buf = Buffer.from(blob, 'base64url');
  if (buf.length < 29) throw new Error('Geçersiz token blob');
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const data = buf.subarray(28);
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}
