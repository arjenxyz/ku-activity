import { isAppRole, type AppRole } from '@/lib/auth/roles';

/**
 * Signed demo-session cookie.
 *
 * Format: `<role>.<issuedAtEpochSeconds>.<base64url HMAC-SHA256>` keyed by
 * `DEMO_SESSION_SECRET`. Uses Web Crypto so it runs in the Edge middleware
 * as well as in Node route handlers.
 */

export const DEMO_COOKIE = 'ems_demo_role';
export const DEMO_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

const encoder = new TextEncoder();

function demoSecret(): string | null {
  const secret = process.env.DEMO_SESSION_SECRET;
  return secret && secret.length > 0 ? secret : null;
}

/** Demo login is on only with DEMO_MODE=true and a non-empty DEMO_SESSION_SECRET. */
export function isDemoModeEnabled(): boolean {
  return process.env.DEMO_MODE === 'true' && demoSecret() !== null;
}

export function demoCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: DEMO_COOKIE_MAX_AGE_SECONDS,
    secure: process.env.NODE_ENV === 'production',
  };
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
  try {
    const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(new ArrayBuffer(binary.length));
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

/** Returns a signed cookie value, or null when demo mode is off. */
export async function signDemoCookie(role: AppRole, nowMs: number = Date.now()): Promise<string | null> {
  const secret = demoSecret();
  if (!isDemoModeEnabled() || !secret) return null;
  const payload = `${role}.${Math.floor(nowMs / 1000)}`;
  const signature = await crypto.subtle.sign('HMAC', await hmacKey(secret), encoder.encode(payload));
  return `${payload}.${toBase64Url(new Uint8Array(signature))}`;
}

/**
 * Returns the role in a valid, unexpired cookie. Null when demo mode is off,
 * the value is malformed, the signature does not match or it is older than 7 days.
 */
export async function verifyDemoCookie(
  value: string | undefined | null,
  nowMs: number = Date.now()
): Promise<AppRole | null> {
  const secret = demoSecret();
  if (!value || !isDemoModeEnabled() || !secret) return null;

  const parts = value.split('.');
  if (parts.length !== 3) return null;
  const [role, issuedRaw, signatureRaw] = parts;
  if (!isAppRole(role) || !/^\d{1,12}$/.test(issuedRaw)) return null;

  const signature = fromBase64Url(signatureRaw);
  if (!signature || signature.length !== 32) return null;

  // crypto.subtle.verify compares the MAC in constant time.
  let valid = false;
  try {
    valid = await crypto.subtle.verify(
      'HMAC',
      await hmacKey(secret),
      signature,
      encoder.encode(`${role}.${issuedRaw}`)
    );
  } catch {
    return null;
  }
  if (!valid) return null;

  const issuedAt = Number(issuedRaw);
  const ageSeconds = Math.floor(nowMs / 1000) - issuedAt;
  // Allow a small clock skew into the future, never more than the max age into the past.
  if (ageSeconds < -60 || ageSeconds > DEMO_COOKIE_MAX_AGE_SECONDS) return null;

  return role;
}
