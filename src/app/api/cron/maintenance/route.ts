import { NextResponse } from 'next/server';
import { authorizeCronRequest } from '@/lib/cron-auth';
import { createSupabaseMaintenanceStore } from '@/lib/automation/maintenance';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Bakım işi. cron-job.org 15 dakikada bir çağırır:
 *   GET /api/cron/maintenance   Authorization: Bearer <CRON_SECRET>
 * Tüm iş veritabanındaki `run_maintenance()` içindedir (014_automation.sql): kayıt kapanışı,
 * etkinlik tamamlama, süresinde ödenmeyen kayıtların iptali, süresi geçen elden ödeme ve kasa
 * devirleri, eski QR kopyaları, kancalar, kota bekçisi. Bu rota başka hiçbir şey yazmaz.
 * Bir adım hata verirse diğerleri yine çalışır; yanıt 200 ve ok=false olur, hata özete yazılır
 * (automation_runs.ok=false; /api/health "maintenance" işini bayat görür ve uyarır).
 */
export async function GET(request: Request) {
  if (!authorizeCronRequest(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const started = Date.now();
  try {
    const summary = await createSupabaseMaintenanceStore().run();
    return NextResponse.json(
      { ...summary, durationMs: Date.now() - started },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('[cron/maintenance]', err instanceof Error ? err.message : err);
    return NextResponse.json({ ok: false, error: 'MAINTENANCE_FAILED' }, { status: 500 });
  }
}
