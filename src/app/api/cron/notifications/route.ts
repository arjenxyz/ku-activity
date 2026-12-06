import { NextResponse } from 'next/server';
import { authorizeCronRequest } from '@/lib/cron-auth';
import { getEmailConfig } from '@/lib/email/config';
import { createResendSender } from '@/lib/email/resend-sender';
import { createSupabaseOutboxStore } from '@/lib/email/supabase-store';
import { dryRunSender, runNotificationCycle } from '@/lib/email/worker';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * E-posta bildirim döngüsü. Harici bir cron (ör. cron-job.org) 10 dakikada bir çağırır:
 *   GET /api/cron/notifications   Authorization: Bearer <CRON_SECRET>
 * 1) 24 saat / 2 saat / ödeme hatırlatmalarını sıraya koyar,
 * 2) sırası gelen en fazla 50 e-postayı doğrulayıp Resend ile gönderir.
 * RESEND_API_KEY yoksa yalnızca 1. adım çalışır. EMAIL_DRY_RUN=true hiçbir şey göndermez.
 */
export async function GET(request: Request) {
  if (!authorizeCronRequest(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const config = getEmailConfig();
  const started = Date.now();
  try {
    const store = createSupabaseOutboxStore();
    const sender = config.dryRun ? dryRunSender : config.apiKey ? createResendSender(config) : null;
    const summary = await runNotificationCycle(store, sender, config);
    return NextResponse.json(
      { ok: true, dryRun: config.dryRun, ...summary, durationMs: Date.now() - started },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    // Ayrıntı loglara; yanıtta yalnızca genel bir mesaj (anahtar veya adres sızmasın)
    console.error('[cron/notifications]', err instanceof Error ? err.message : err);
    return NextResponse.json({ ok: false, error: 'NOTIFICATION_CYCLE_FAILED' }, { status: 500 });
  }
}
