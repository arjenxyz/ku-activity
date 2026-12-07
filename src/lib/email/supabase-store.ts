import 'server-only';
import { createAdminClient } from '@/utils/supabase/admin';
import type { ClaimedNotification, OutboxStore } from './worker';
import { parseEmailBudget } from '@/lib/automation/budget';

/** Outbox, service role ile yalnızca RPC'ler üzerinden kullanılır (011_notifications.sql). */
export function createSupabaseOutboxStore(): OutboxStore {
  const db = createAdminClient();
  return {
    async enqueueDue() {
      const { data, error } = await db.rpc('enqueue_due_notifications');
      if (error) throw new Error(`enqueue_due_notifications: ${error.message}`);
      return (data ?? {}) as Record<string, number>;
    },
    async claim(limit) {
      const { data, error } = await db.rpc('claim_notifications', { p_limit: limit });
      if (error) throw new Error(`claim_notifications: ${error.message}`);
      return (data ?? []) as ClaimedNotification[];
    },
    async finish(id, resendId, errorText, retryable) {
      const { error } = await db.rpc('finish_notification', {
        p_id: id,
        p_resend_id: resendId,
        p_error: errorText,
        p_retryable: retryable,
      });
      if (error) throw new Error(`finish_notification: ${error.message}`);
    },
    async budget() {
      const { data, error } = await db.rpc('notification_send_budget');
      if (error) throw new Error(`notification_send_budget: ${error.message}`);
      return parseEmailBudget(data);
    },
  };
}

export async function suppressEmailAddress(email: string, reason: string) {
  const db = createAdminClient();
  const { data, error } = await db.rpc('suppress_email_address', { p_email: email, p_reason: reason });
  if (error) throw new Error(`suppress_email_address: ${error.message}`);
  return (data as number | null) ?? 0;
}
