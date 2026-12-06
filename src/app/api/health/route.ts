import { NextResponse } from 'next/server';
import { authorizeCronRequest } from '@/lib/cron-auth';
import { checkDatabase, cronFreshness } from '@/lib/monitoring/health';

export const dynamic = 'force-dynamic';
export const maxDuration = 15;

const NO_STORE = { 'Cache-Control': 'no-store, max-age=0' };

/**
 * Uptime check for UptimeRobot / cron-job.org (see docs/monitoring.md).
 *
 * Public: `{ ok, db, time }`, 200 when the database answers, 503 when not. Nothing else is
 * revealed (no versions, keys or counts). With `Authorization: Bearer <CRON_SECRET>` it adds
 * `cron` (minutes since each scheduled job last succeeded) and turns `ok` false when the
 * maintenance job is more than 60 minutes late.
 */
export async function GET(request: Request) {
  const db = await checkDatabase();
  const body: {
    ok: boolean;
    db: 'ok' | 'down';
    time: string;
    cron?: Record<string, number | null>;
    stale?: string[];
  } = { ok: db === 'ok', db, time: new Date().toISOString() };

  if (db === 'ok' && authorizeCronRequest(request)) {
    const cron = await cronFreshness();
    if (cron) {
      body.cron = cron.ages;
      if (cron.stale.length > 0) {
        body.stale = cron.stale;
        body.ok = false;
      }
    }
  }

  return NextResponse.json(body, { status: body.ok ? 200 : 503, headers: NO_STORE });
}
