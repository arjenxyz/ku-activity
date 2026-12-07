import { createHash } from 'node:crypto';
import { render } from 'react-email';
import { isAllowedRecipient, type EmailConfig } from './config';
import { buildEmail, isNotificationKind, OPTIONAL_KIND_CATEGORY } from './registry';
import { toEmailLocale } from './format';
import { createPreferencesToken, oneClickUnsubscribeUrl, preferencesUrl } from './links';
import { sendLimitFor, type EmailBudget } from '@/lib/automation/budget';

/** claim_notifications() satırı */
export type ClaimedNotification = {
  id: string;
  kind: string;
  dedupe_key: string;
  to_email: string;
  full_name: string | null;
  profile_id: string;
  payload: unknown;
  attempts: number;
  /** Alıcının e-posta dili (notification_preferences.email_locale), varsayılan 'tr' */
  locale?: string | null;
};

export interface OutboxStore {
  enqueueDue(): Promise<Record<string, number>>;
  claim(limit: number): Promise<ClaimedNotification[]>;
  finish(id: string, resendId: string | null, error: string | null, retryable: boolean): Promise<void>;
  /** Günlük Resend bütçesi (014). Yoksa sınır uygulanmaz. */
  budget?(): Promise<EmailBudget>;
}

export type OutgoingEmail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  headers: Record<string, string>;
  tags: { name: string; value: string }[];
  idempotencyKey: string;
};

export type SendResult = { id: string } | { error: string; retryable: boolean };

export interface EmailSender {
  send(email: OutgoingEmail): Promise<SendResult>;
}

export type RunSummary = {
  enqueued: Record<string, number>;
  claimed: number;
  sent: number;
  failed: number;
  retried: number;
  skippedSending: boolean;
  /** Bu çalıştırmadan önce bugün kalan e-posta hakkı (bütçe yoksa null) */
  budgetRemaining: number | null;
  /** Günlük bütçe doldu; kalan satırlar yarın önceliğe göre gönderilir */
  budgetExhausted: boolean;
};

/**
 * Bir e-postayı hazırlar. İdempotency anahtarı = dedupe_key + içerik özeti:
 * çöken bir çalıştırmanın tekrarı aynı içeriği üretir ve Resend ikinci kez göndermez;
 * içerik gerçekten değiştiyse (ör. etkinlik yeniden kaydırıldı) yeni anahtar oluşur.
 */
export async function prepareEmail(row: ClaimedNotification, config: EmailConfig, now?: Date): Promise<OutgoingEmail> {
  if (!isNotificationKind(row.kind)) throw new Error(`unknown kind ${row.kind}`);
  const token = config.linkSecret ? createPreferencesToken(row.profile_id, config.linkSecret) : null;
  const category = OPTIONAL_KIND_CATEGORY[row.kind];
  const unsubscribe = token && category ? oneClickUnsubscribeUrl(config.baseUrl, token, category) : null;

  const built = buildEmail(row.kind, row.payload, {
    locale: toEmailLocale(row.locale),
    baseUrl: config.baseUrl,
    fullName: row.full_name,
    preferencesUrl: token ? preferencesUrl(config.baseUrl, token) : null,
    unsubscribeUrl: unsubscribe,
    now,
  });
  const html = await render(built.element);
  const text = await render(built.element, { plainText: true });

  const headers: Record<string, string> = {
    // Gmail/Outlook iş parçacığı oluşturmasın diye her e-posta kendi kimliğini taşır
    'X-Entity-Ref-ID': row.id,
  };
  if (unsubscribe) {
    headers['List-Unsubscribe'] = `<${unsubscribe}>`;
    headers['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click';
  }
  const digest = createHash('sha256').update(built.subject).update(html).digest('hex').slice(0, 16);
  return {
    to: row.to_email,
    subject: built.subject,
    html,
    text,
    headers,
    tags: [{ name: 'kind', value: row.kind }],
    idempotencyKey: `${row.dedupe_key}/${digest}`.slice(0, 256),
  };
}

/**
 * Cron adımı: hatırlatmaları sıraya koy, sonra sıradakileri gönder.
 * RESEND_API_KEY yoksa (ve dry-run değilse) yalnızca sıraya koyar; satırlar bekler.
 */
export async function runNotificationCycle(
  store: OutboxStore,
  sender: EmailSender | null,
  config: EmailConfig,
  options: { limit?: number; concurrency?: number; now?: Date } = {}
): Promise<RunSummary> {
  const summary: RunSummary = {
    enqueued: {},
    claimed: 0,
    sent: 0,
    failed: 0,
    retried: 0,
    skippedSending: false,
    budgetRemaining: null,
    budgetExhausted: false,
  };
  summary.enqueued = await store.enqueueDue();

  if (!sender) {
    summary.skippedSending = true;
    return summary;
  }

  // Resend Free: günde 100 e-posta, Supabase Auth e-postalarıyla paylaşılır. Bütçe dolunca
  // hiçbir satır alınmaz (claim edilmeyen satır kuyrukta bekler, durum değişmez).
  const budget = store.budget ? await store.budget() : null;
  summary.budgetRemaining = budget ? budget.remaining : null;
  const limit = sendLimitFor(options.limit ?? 50, budget);
  if (limit <= 0) {
    summary.budgetExhausted = true;
    return summary;
  }

  const rows = await store.claim(limit);
  summary.claimed = rows.length;
  const queue = [...rows];
  const workers = Array.from({ length: Math.max(1, Math.min(options.concurrency ?? 4, queue.length)) }, async () => {
    for (let row = queue.shift(); row; row = queue.shift()) {
      const outcome = await deliver(row, sender, config, options.now);
      await store.finish(row.id, outcome.id, outcome.error, outcome.retryable);
      if (outcome.error === null) summary.sent += 1;
      else if (outcome.retryable && row.attempts < 5) summary.retried += 1;
      else summary.failed += 1;
    }
  });
  await Promise.all(workers);
  return summary;
}

async function deliver(
  row: ClaimedNotification,
  sender: EmailSender,
  config: EmailConfig,
  now?: Date
): Promise<{ id: string | null; error: string | null; retryable: boolean }> {
  if (!isAllowedRecipient(row.to_email, config.allowlist)) {
    return { id: null, error: 'not_in_allowlist', retryable: false };
  }
  let email: OutgoingEmail;
  try {
    email = await prepareEmail(row, config, now);
  } catch (err) {
    return { id: null, error: `render_failed: ${err instanceof Error ? err.message : 'unknown'}`, retryable: false };
  }
  try {
    const result = await sender.send(email);
    if ('id' in result) return { id: result.id, error: null, retryable: false };
    return { id: null, error: result.error, retryable: result.retryable };
  } catch (err) {
    return { id: null, error: err instanceof Error ? err.message : 'send_failed', retryable: true };
  }
}

/** Dry-run: hiçbir şey göndermez, satırı "dry-run" kimliğiyle kapatır. */
export const dryRunSender: EmailSender = {
  async send(email) {
    return { id: `dry-run:${email.idempotencyKey.slice(0, 40)}` };
  },
};
