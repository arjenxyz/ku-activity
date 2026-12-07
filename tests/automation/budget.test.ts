import { describe, expect, it } from 'vitest';
import { parseEmailBudget, sendLimitFor, type EmailBudget } from '@/lib/automation/budget';
import type { EmailConfig } from '@/lib/email/config';
import { samplePayload } from '@/lib/email/registry';
import {
  runNotificationCycle,
  type ClaimedNotification,
  type EmailSender,
  type OutboxStore,
} from '@/lib/email/worker';

const config: EmailConfig = {
  apiKey: 're_test',
  from: 'Buluşuruz <merhaba@bildirim.example>',
  replyTo: null,
  dryRun: false,
  allowlist: [],
  baseUrl: 'https://bulusuruz.example',
  linkSecret: 'test-email-link-secret-0123456789abcdef',
};

type QueueRow = { id: string; kind: string; priority: number; day: number };

/**
 * Fake outbox with the same rules as 014: budget = 90 - 20 per Istanbul day, claim in
 * priority order (small number first). `day` moves the fake clock.
 */
function fakeStore(queue: QueueRow[], budget = { budget: 90, reserve: 20 }) {
  const state = { day: 0, sentByDay: new Map<number, number>(), sentOrder: [] as string[] };
  const limit = budget.budget - budget.reserve;
  const store: OutboxStore = {
    async enqueueDue() {
      return {};
    },
    async budget(): Promise<EmailBudget> {
      const sent = state.sentByDay.get(state.day) ?? 0;
      return { ...budget, limit, sent_today: sent, remaining: Math.max(limit - sent, 0) };
    },
    async claim(n) {
      const picked = queue
        .filter((r) => r.day <= state.day)
        .sort((a, b) => a.priority - b.priority)
        .slice(0, n);
      for (const r of picked) queue.splice(queue.indexOf(r), 1);
      return picked.map(
        (r): ClaimedNotification => ({
          id: r.id,
          kind: r.kind,
          dedupe_key: `${r.kind}/${r.id}`,
          to_email: 'ayse@example.test',
          full_name: 'Ayşe Yılmaz',
          profile_id: '00000000-0000-4000-8000-000000000002',
          payload: samplePayload(r.kind as never),
          attempts: 1,
        })
      );
    },
    async finish(id, _resendId, error) {
      if (error === null) {
        state.sentByDay.set(state.day, (state.sentByDay.get(state.day) ?? 0) + 1);
        state.sentOrder.push(id);
      }
    },
  };
  return { store, state };
}

const sender: EmailSender = {
  async send(email) {
    return { id: `re_${email.idempotencyKey.slice(0, 8)}` };
  },
};

describe('email budget helpers', () => {
  it('parses the RPC answer defensively', () => {
    expect(parseEmailBudget({ budget: 90, reserve: 20, limit: 70, sent_today: '5', remaining: 65 })).toEqual({
      budget: 90,
      reserve: 20,
      limit: 70,
      sent_today: 5,
      remaining: 65,
    });
    expect(parseEmailBudget(null).remaining).toBe(0);
    expect(parseEmailBudget({ remaining: -3 }).remaining).toBe(0);
  });

  it('caps the claim size by the remaining budget', () => {
    const b = parseEmailBudget({ remaining: 7 });
    expect(sendLimitFor(50, b)).toBe(7);
    expect(sendLimitFor(5, b)).toBe(5);
    expect(sendLimitFor(50, null)).toBe(50);
    expect(sendLimitFor(50, parseEmailBudget({ remaining: 0 }))).toBe(0);
  });
});

describe('notifications cron with a daily budget', () => {
  it('stops at the budget and resumes the next day in priority order', async () => {
    // 70 reminders (priority 5) and, later the same day, 10 payment e-mails (priority 3)
    const queue: QueueRow[] = [
      ...Array.from({ length: 70 }, (_, i) => ({ id: `rem-${i}`, kind: 'event_reminder_24h', priority: 5, day: 0 })),
    ];
    const { store, state } = fakeStore(queue);

    const first = await runNotificationCycle(store, sender, config, { limit: 50 });
    expect(first.sent).toBe(50);
    expect(first.budgetRemaining).toBe(70);

    queue.push(...Array.from({ length: 10 }, (_, i) => ({ id: `pay-${i}`, kind: 'payment_due', priority: 3, day: 0 })));
    const second = await runNotificationCycle(store, sender, config, { limit: 50 });
    // only 20 left today: the 10 payment e-mails go first, then 10 reminders
    expect(second.sent).toBe(20);
    expect(state.sentOrder.slice(50, 60).every((id) => id.startsWith('pay-'))).toBe(true);

    const third = await runNotificationCycle(store, sender, config, { limit: 50 });
    expect(third).toMatchObject({ claimed: 0, sent: 0, budgetExhausted: true, budgetRemaining: 0 });
    expect(queue).toHaveLength(10); // still queued, nothing lost

    state.day = 1;
    const nextDay = await runNotificationCycle(store, sender, config, { limit: 50 });
    expect(nextDay.sent).toBe(10);
    expect(nextDay.budgetExhausted).toBe(false);
    expect(queue).toHaveLength(0);
  });

  it('works without a budget (older stores)', async () => {
    const { store } = fakeStore([{ id: 'a', kind: 'payment_due', priority: 3, day: 0 }]);
    delete (store as Partial<OutboxStore>).budget;
    const summary = await runNotificationCycle(store, sender, config);
    expect(summary).toMatchObject({ sent: 1, budgetRemaining: null, budgetExhausted: false });
  });
});
