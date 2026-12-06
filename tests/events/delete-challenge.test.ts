import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DELETE_CHALLENGE_TTL_MS,
  DeleteChallengeConfigError,
  issueDeleteChallenge,
  verifyDeleteChallenge,
} from '@/lib/events/delete-challenge';
import { EVENT_ID } from './fake-db';

const OTHER_ID = '1b8f4c1e-2d6a-4f3b-9c1e-2d6a4f3b9c1e';

describe('stateless delete challenge', () => {
  beforeEach(() => vi.stubEnv('EVENT_DELETE_SECRET', 'test-only-event-delete-secret-0123456789'));
  afterEach(() => vi.unstubAllEnvs());

  it('issues a 6-digit code and verifies it', () => {
    const { code, challenge } = issueDeleteChallenge(EVENT_ID);
    expect(code).toMatch(/^\d{6}$/);
    expect(verifyDeleteChallenge(EVENT_ID, code, challenge)).toBe('ok');
  });

  it('rejects a wrong code', () => {
    const { code, challenge } = issueDeleteChallenge(EVENT_ID);
    const wrong = code === '123456' ? '654321' : '123456';
    expect(verifyDeleteChallenge(EVENT_ID, wrong, challenge)).toBe('invalid');
  });

  it('rejects another event', () => {
    const { code, challenge } = issueDeleteChallenge(EVENT_ID);
    expect(verifyDeleteChallenge(OTHER_ID, code, challenge)).toBe('invalid');
  });

  it('rejects an expired challenge', () => {
    const now = Date.now();
    const { code, challenge } = issueDeleteChallenge(EVENT_ID, now);
    expect(verifyDeleteChallenge(EVENT_ID, code, challenge, now + DELETE_CHALLENGE_TTL_MS - 1)).toBe('ok');
    expect(verifyDeleteChallenge(EVENT_ID, code, challenge, now + DELETE_CHALLENGE_TTL_MS + 1)).toBe('expired');
  });

  it('rejects a tampered expiry or signature', () => {
    const { code, challenge } = issueDeleteChallenge(EVENT_ID);
    const [expiresAt, sig] = challenge.split('.');
    const later = `${Number(expiresAt) + 3_600_000}.${sig}`;
    expect(verifyDeleteChallenge(EVENT_ID, code, later)).toBe('invalid');
    const flipped = `${expiresAt}.${sig[0] === 'A' ? 'B' : 'A'}${sig.slice(1)}`;
    expect(verifyDeleteChallenge(EVENT_ID, code, flipped)).toBe('invalid');
    expect(verifyDeleteChallenge(EVENT_ID, code, 'garbage')).toBe('invalid');
  });

  it('rejects a challenge signed with another secret', () => {
    const { code, challenge } = issueDeleteChallenge(EVENT_ID);
    vi.stubEnv('EVENT_DELETE_SECRET', 'another-secret-another-secret-0123456789');
    expect(verifyDeleteChallenge(EVENT_ID, code, challenge)).toBe('invalid');
  });

  it('refuses to work without a secret', () => {
    vi.stubEnv('EVENT_DELETE_SECRET', '');
    expect(() => issueDeleteChallenge(EVENT_ID)).toThrow(DeleteChallengeConfigError);
  });
});
