import 'server-only';
import { createAdminClient } from '@/utils/supabase/admin';

/** Abort the database probe after this long so the uptime monitor sees a fast 503, not a hang. */
export const DB_TIMEOUT_MS = 4_000;

/** Jobs that must have succeeded within this many minutes, else `/api/health` reports not ok. */
export const CRON_MAX_AGE_MINUTES: Record<string, number> = {
  maintenance: 60,
};

/**
 * Cheapest possible round trip: a HEAD request for at most one row of `profiles`, no count.
 * Same work whether or not rows exist, so the answer reveals nothing about the data.
 */
export async function checkDatabase(): Promise<'ok' | 'down'> {
  try {
    const admin = createAdminClient();
    const { error } = await admin
      .from('profiles')
      .select('id', { head: true })
      .limit(1)
      .abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS));
    return error ? 'down' : 'ok';
  } catch {
    return 'down';
  }
}

type RunRow = { job: string; finished_at: string | null };

/**
 * Minutes since each job in `automation_runs` (AUTO-01, migration 012) last finished successfully.
 * Returns null when the table does not exist yet, so health stays green before AUTO-01 ships.
 */
export async function cronFreshness(now = Date.now()): Promise<{ ages: Record<string, number | null>; stale: string[] } | null> {
  let rows: RunRow[];
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from('automation_runs')
      .select('job, finished_at')
      .eq('ok', true)
      .not('finished_at', 'is', null)
      .order('finished_at', { ascending: false })
      .limit(500)
      .abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS));
    if (error) return null;
    rows = (data ?? []) as RunRow[];
  } catch {
    return null;
  }

  const ages: Record<string, number | null> = {};
  for (const job of Object.keys(CRON_MAX_AGE_MINUTES)) ages[job] = null;
  for (const row of rows) {
    if (ages[row.job] !== undefined && ages[row.job] !== null) continue;
    const finished = row.finished_at ? Date.parse(row.finished_at) : NaN;
    if (Number.isNaN(finished)) continue;
    ages[row.job] = Math.max(0, Math.floor((now - finished) / 60_000));
  }

  const stale = Object.entries(CRON_MAX_AGE_MINUTES)
    .filter(([job, max]) => ages[job] === null || (ages[job] as number) > max)
    .map(([job]) => job);
  return { ages, stale };
}
