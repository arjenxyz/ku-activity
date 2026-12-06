import { describe, expect, it, vi } from 'vitest';
import type { EmailConfig } from '@/lib/email/config';
import { verifyPreferencesToken } from '@/lib/email/links';
import { samplePayload, SAMPLE_NOW } from '@/lib/email/registry';
import {
  dryRunSender,
  prepareEmail,
  runNotificationCycle,
  type ClaimedNotification,
  type EmailSender,
  type OutboxStore,
} from '@/lib/email/worker';
import { isRetryableStatus } from '@/lib/email/resend-sender';


const SECRET = 'test-email-link-secret-0123456789abcdef';
const config: EmailConfig = {
  apiKey: 're_test',
  from: 'Buluşuruz <merhaba@bildirim.example>',
  replyTo: null,
  dryRun: false,
  allowlist: [],
  baseUrl: 'https://bulusuruz.example',
  linkSecret: SECRET,
};

function row(kind: string, overrides: Partial<ClaimedNotification> = {}): ClaimedNotification {
  return {
    id: `id-${kind}`,
    kind,
    dedupe_key: `${kind}/reg-1`,
    to_email: 'ayse@example.test',
    full_name: 'Ayşe Yılmaz',
    profile_id: '00000000-0000-4000-8000-000000000002',
    payload: samplePayload(kind as never),
    attempts: 1,
    ...overrides,
  };
}

function fakeStore(rows: ClaimedNotification[]) {
  const finished: Array<{ id: string; resendId: string | null; error: string | null; retryable: boolean }> = [];
  const store: OutboxStore = {
    enqueueDue: vi.fn(async () => ({ reminder_24h: 1 })),
    claim: vi.fn(async () => rows),
    finish: vi.fn(async (id, resendId, error, retryable) => {
      finished.push({ id, resendId, error, retryable });
    }),
  };
  return { store, finished };
}

describe('prepareEmail', () => {
  it('adds one-click unsubscribe headers only to optional e-mails', async () => {
    const reminder = await prepareEmail(row('event_reminder_24h'), config, SAMPLE_NOW);
    expect(reminder.headers['List-Unsubscribe']).toMatch(/^<https:\/\/bulusuruz\.example\/api\/notifications\/unsubscribe\?t=.+&c=reminders>$/);
    expect(reminder.headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
    const token = new URL(reminder.headers['List-Unsubscribe'].slice(1, -1)).searchParams.get('t');
    expect(verifyPreferencesToken(token, SECRET)).toBe('00000000-0000-4000-8000-000000000002');

    const receipt = await prepareEmail(row('payment_confirmed'), config, SAMPLE_NOW);
    expect(receipt.headers['List-Unsubscribe']).toBeUndefined();
    expect(receipt.html).toContain('/eposta-tercihleri?t=');
  });

  it('uses a stable idempotency key for the same content and a new one when content changes', async () => {
    const a = await prepareEmail(row('payment_due'), config, SAMPLE_NOW);
    const b = await prepareEmail(row('payment_due'), config, SAMPLE_NOW);
    expect(a.idempotencyKey).toBe(b.idempotencyKey);
    expect(a.idempotencyKey.startsWith('payment_due/reg-1/')).toBe(true);
    const changed = await prepareEmail(
      row('payment_due', { payload: { ...samplePayload('payment_due'), registration_no: 'KPD-999999' } }),
      config,
      SAMPLE_NOW
    );
    expect(changed.idempotencyKey).not.toBe(a.idempotencyKey);
  });

  it("renders in the recipient's language and falls back to Turkish", async () => {
    const en = await prepareEmail(row('payment_confirmed', { locale: 'en' }), config, SAMPLE_NOW);
    expect(en.subject).toMatch(/^Cash payment received/);
    expect(en.html).toContain('lang="en"');
    expect(en.html).toContain('Email preferences');
    const fallback = await prepareEmail(row('payment_confirmed', { locale: 'de' }), config, SAMPLE_NOW);
    expect(fallback.subject).toMatch(/^Elden ödemen/);
    const missing = await prepareEmail(row('payment_confirmed', { locale: null }), config, SAMPLE_NOW);
    expect(missing.html).toContain('lang="tr"');
  });

  it('works without a link secret (no preference links at all)', async () => {
    const email = await prepareEmail(row('event_reminder_24h'), { ...config, linkSecret: null }, SAMPLE_NOW);
    expect(email.headers['List-Unsubscribe']).toBeUndefined();
    expect(email.html).not.toContain('eposta-tercihleri');
  });
});

describe('runNotificationCycle', () => {
  it('only enqueues when no sender is configured', async () => {
    const { store } = fakeStore([row('payment_due')]);
    const summary = await runNotificationCycle(store, null, config);
    expect(summary.skippedSending).toBe(true);
    expect(store.claim).not.toHaveBeenCalled();
  });

  it('sends claimed rows and records the outcome of each', async () => {
    const rows = [row('payment_due'), row('event_reminder_2h'), row('event_cancelled'), row('refund_completed')];
    const { store, finished } = fakeStore(rows);
    const sender: EmailSender = {
      send: vi.fn(async (email) => {
        if (email.tags[0].value === 'event_reminder_2h') return { error: 'rate_limit_exceeded (429)', retryable: true };
        if (email.tags[0].value === 'event_cancelled') return { error: 'validation_error (422)', retryable: false };
        if (email.tags[0].value === 'refund_completed') throw new Error('socket hang up');
        return { id: 're_abc' };
      }),
    };
    const summary = await runNotificationCycle(store, sender, config, { now: SAMPLE_NOW });
    expect(summary).toMatchObject({ claimed: 4, sent: 1, retried: 2, failed: 1 });
    const byId = Object.fromEntries(finished.map((f) => [f.id, f]));
    expect(byId['id-payment_due']).toEqual({ id: 'id-payment_due', resendId: 're_abc', error: null, retryable: false });
    expect(byId['id-event_reminder_2h'].retryable).toBe(true);
    expect(byId['id-event_cancelled'].retryable).toBe(false);
    expect(byId['id-refund_completed']).toMatchObject({ error: 'socket hang up', retryable: true });
  });

  it('never sends outside the allowlist', async () => {
    const { store, finished } = fakeStore([row('payment_due')]);
    const sender: EmailSender = { send: vi.fn(async () => ({ id: 're_x' })) };
    await runNotificationCycle(store, sender, { ...config, allowlist: ['@team.example'] });
    expect(sender.send).not.toHaveBeenCalled();
    expect(finished[0]).toMatchObject({ error: 'not_in_allowlist', retryable: false });
  });

  it('marks unknown kinds as failed without sending', async () => {
    const { store, finished } = fakeStore([row('nope')]);
    const sender: EmailSender = { send: vi.fn(async () => ({ id: 're_x' })) };
    await runNotificationCycle(store, sender, config);
    expect(sender.send).not.toHaveBeenCalled();
    expect(finished[0].error).toMatch(/^render_failed/);
  });

  it('dry-run closes rows without a network call', async () => {
    const { store, finished } = fakeStore([row('payment_due')]);
    await runNotificationCycle(store, dryRunSender, config);
    expect(finished[0].resendId).toMatch(/^dry-run:/);
  });
});

describe('Resend error classification', () => {
  it('retries 429, 5xx and network errors only', () => {
    expect(isRetryableStatus(429)).toBe(true);
    expect(isRetryableStatus(500)).toBe(true);
    expect(isRetryableStatus(null)).toBe(true);
    expect(isRetryableStatus(422)).toBe(false);
    expect(isRetryableStatus(403)).toBe(false);
    expect(isRetryableStatus(409)).toBe(false);
  });
});
