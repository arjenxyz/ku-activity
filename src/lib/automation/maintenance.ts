import 'server-only';
import { createAdminClient } from '@/utils/supabase/admin';

/** run_maintenance() özeti (014_automation.sql). Adım başına sayılar, kanca sonuçları, hatalar. */
export type MaintenanceSummary = {
  ok: boolean;
  registration_closed?: number;
  events_completed?: number;
  unpaid_cancelled?: number;
  cash_handoffs_deleted?: number;
  custody_expired?: number;
  qr_tokens_cleared?: number;
  hooks?: Record<string, unknown>;
  quota?: Record<string, unknown>;
  errors?: Record<string, string>;
  [key: string]: unknown;
};

export interface MaintenanceStore {
  run(): Promise<MaintenanceSummary>;
}

export function createSupabaseMaintenanceStore(): MaintenanceStore {
  const db = createAdminClient();
  return {
    async run() {
      const { data, error } = await db.rpc('run_maintenance');
      if (error) throw new Error(`run_maintenance: ${error.message}`);
      const summary = (data ?? {}) as MaintenanceSummary;
      return { ...summary, ok: summary.ok === true };
    },
  };
}

/** Cron rotalarının kendi çalıştırmalarını automation_runs'a yazması (en iyi çaba, hata yutulur). */
export async function logAutomationRun(job: string, ok: boolean, summary: Record<string, unknown>, startedAt: Date) {
  try {
    const db = createAdminClient();
    await db.rpc('log_automation_run', {
      p_job: job,
      p_ok: ok,
      p_summary: summary,
      p_started_at: startedAt.toISOString(),
    });
  } catch {
    // kayıt tutulamadı diye cron başarısız sayılmaz
  }
}
