import 'server-only';
import { Resend } from 'resend';
import type { EmailConfig } from './config';
import type { EmailSender } from './worker';

/** 429 ve 5xx geçicidir; 4xx (geçersiz adres, doğrulanmamış alan adı, 409 idempotency) kalıcıdır. */
export function isRetryableStatus(status: number | null | undefined) {
  if (status === null || status === undefined) return true;
  return status === 429 || status >= 500;
}

export function createResendSender(config: EmailConfig): EmailSender {
  if (!config.apiKey) throw new Error('RESEND_API_KEY eksik');
  const resend = new Resend(config.apiKey);
  return {
    async send(email) {
      const { data, error } = await resend.emails.send(
        {
          from: config.from,
          to: [email.to],
          subject: email.subject,
          html: email.html,
          text: email.text,
          headers: email.headers,
          tags: email.tags,
          ...(config.replyTo ? { replyTo: config.replyTo } : {}),
        },
        { idempotencyKey: email.idempotencyKey }
      );
      if (error || !data) {
        const status = (error as { statusCode?: number | null } | null)?.statusCode ?? null;
        return {
          error: `${error?.name ?? 'resend_error'}${status ? ` (${status})` : ''}: ${error?.message ?? 'no data'}`.slice(0, 400),
          retryable: isRetryableStatus(status),
        };
      }
      return { id: data.id };
    },
  };
}
