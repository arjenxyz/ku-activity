import { NextResponse } from 'next/server';
import { authorizeCronRequest } from '@/lib/cron-auth';
import { getEmailConfig } from '@/lib/email/config';
import { createResendSender } from '@/lib/email/resend-sender';
import { createSupabaseOutboxStore } from '@/lib/email/supabase-store';
import { dryRunSender, runNotificationCycle } from '@/lib/email/worker';
import { logAutomationRun } from '@/lib/automation/maintenance';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * E-posta bildirim döngüsü. Harici bir cron (ör. cron-job.org) 10 dakikada bir çağırır:
 *   GET /api/cron/notifications   Authorization: Bearer <CRON_SECRET>
 * 1) 24 saat / 2 saat / ödeme hatırlatmalarını sıraya koyar,
 * 2) sırası gelen en fazla 50 e-postayı doğrulayıp Resend ile gönderir.
 * RESEND_API_KEY yoksa yalnızca 1. adım çalışır. EMAIL_DRY_RUN=true hiçbir şey göndermez.
 * Günlük Resend bütçesi (app_settings.resend_daily_budget - auth_mail_reserve) dolunca
 * gönderim durur; kalan satırlar ertesi gün önceliğe göre gider (014_automation.sql).
 */
export async function GET(request: Request) {
  if (!authorizeCronRequest(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const config = getEmailConfig();
  const started = Date.now();
  const startedAt = new Date(started);
  try {
    const store = createSupabaseOutboxStore();
    const sender = config.dryRun ? dryRunSender : config.apiKey ? createResendSender(config) : null;
    const summary = await runNotificationCycle(store, sender, config);
    await logAutomationRun('notifications', true, { ...summary, dryRun: config.dryRun }, startedAt);
    return NextResponse.json(
      { ok: true, dryRun: config.dryRun, ...summary, durationMs: Date.now() - started },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    // Ayrıntı loglara; yanıtta yalnızca genel bir mesaj (anahtar veya adres sızmasın)
    console.error('[cron/notifications]', err instanceof Error ? err.message : err);
    await logAutomationRun('notifications', false, { error: 'NOTIFICATION_CYCLE_FAILED' }, startedAt);
    return NextResponse.json({ ok: false, error: 'NOTIFICATION_CYCLE_FAILED' }, { status: 500 });
  }
}
