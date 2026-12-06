import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';

/**
 * Stateless delete confirmation for events.
 *
 * The server shows the admin a 6-digit code and hands the browser a signed `challenge`
 * (`<expiresAt>.<HMAC-SHA256(eventId|code|expiresAt)>`, base64url). DELETE sends both back and the
 * server verifies the signature, so any server instance can check a code another instance issued.
 * Key: `EVENT_DELETE_SECRET`.
 */

export const DELETE_CHALLENGE_TTL_MS = 5 * 60 * 1000;

export class DeleteChallengeConfigError extends Error {
  constructor() {
    super('EVENT_DELETE_SECRET is not set');
    this.name = 'DeleteChallengeConfigError';
  }
}

function secret(): string {
  const value = process.env.EVENT_DELETE_SECRET?.trim();
  if (!value) throw new DeleteChallengeConfigError();
  return value;
}

export function isDeleteChallengeConfigured(): boolean {
  return Boolean(process.env.EVENT_DELETE_SECRET?.trim());
}

function sign(eventId: string, code: string, expiresAt: number, key: string): Buffer {
  return createHmac('sha256', key).update(`${eventId}|${code}|${expiresAt}`).digest();
}

/** Issue a code and its signed challenge. Throws DeleteChallengeConfigError without a secret. */
export function issueDeleteChallenge(eventId: string, now: number = Date.now()) {
  const key = secret();
  const code = String(randomInt(100000, 1000000));
  const expiresAt = now + DELETE_CHALLENGE_TTL_MS;
  const challenge = `${expiresAt}.${sign(eventId, code, expiresAt, key).toString('base64url')}`;
  return { code, challenge, expiresAt };
}

export type ChallengeCheck = 'ok' | 'invalid' | 'expired';

/** Verify in constant time. Throws DeleteChallengeConfigError without a secret. */
export function verifyDeleteChallenge(
  eventId: string,
  code: string,
  challenge: string,
  now: number = Date.now()
): ChallengeCheck {
  const key = secret();
  const match = /^(\d{10,16})\.([A-Za-z0-9_-]{43})$/.exec(challenge.trim());
  if (!match || !/^\d{6}$/.test(code)) return 'invalid';
  const expiresAt = Number(match[1]);
  const given = Buffer.from(match[2], 'base64url');
  const expected = sign(eventId, code, expiresAt, key);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return 'invalid';
  if (now > expiresAt) return 'expired';
  return 'ok';
}
