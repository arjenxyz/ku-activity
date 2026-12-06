import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Result = { data?: unknown; error: unknown };
const state: { profiles: Result | 'throw'; runs: Result; calls: string[] } = {
  profiles: { error: null },
  runs: { data: [], error: null },
  calls: [],
};

function builder(table: string) {
  const result = () => {
    if (table === 'profiles') {
      if (state.profiles === 'throw') throw new Error('fetch failed');
      return state.profiles;
    }
    return state.runs;
  };
  const chain: Record<string, unknown> = {};
  for (const m of ['select', 'limit', 'eq', 'not', 'order']) chain[m] = () => chain;
  chain.abortSignal = () => Promise.resolve().then(result);
  return chain;
}

vi.mock('@/utils/supabase/admin', () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      state.calls.push(table);
      return builder(table);
    },
  }),
}));

const { GET } = await import('@/app/api/health/route');

function req(headers: Record<string, string> = {}) {
  return new Request('http://localhost/api/health', { headers });
}

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

beforeEach(() => {
  state.profiles = { error: null };
  state.runs = { data: [], error: null };
  state.calls = [];
  vi.stubEnv('CRON_SECRET', 'test-cron-secret');
});
afterEach(() => vi.unstubAllEnvs());

describe('GET /api/health', () => {
  it('returns 200 { ok, db, time } with no-store when the database answers', async () => {
    const res = await GET(req());
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('no-store');
    const body = await res.json();
    expect(Object.keys(body).sort()).toEqual(['db', 'ok', 'time']);
    expect(body.ok).toBe(true);
    expect(body.db).toBe('ok');
    expect(Number.isNaN(Date.parse(body.time))).toBe(false);
  });

  it('returns 503 db down when the query fails', async () => {
    state.profiles = { error: { message: 'connection refused', code: 'ECONNREFUSED' } };
    const res = await GET(req());
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ ok: false, db: 'down' });
  });

  it('returns 503 when the client cannot reach the database at all', async () => {
    state.profiles = 'throw';
    const res = await GET(req());
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body).toMatchObject({ ok: false, db: 'down' });
    expect(JSON.stringify(body)).not.toContain('fetch failed');
  });

  it('never shows cron details without the secret', async () => {
    state.runs = { data: [{ job: 'maintenance', finished_at: minutesAgo(5) }], error: null };
    const res = await GET(req({ authorization: 'Bearer wrong' }));
    const body = await res.json();
    expect(body.cron).toBeUndefined();
    expect(state.calls).toEqual(['profiles']);
  });

  it('shows minutes since each job with the secret', async () => {
    state.runs = {
      data: [
        { job: 'maintenance', finished_at: minutesAgo(5) },
        { job: 'notifications', finished_at: minutesAgo(12) },
        { job: 'maintenance', finished_at: minutesAgo(20) },
      ],
      error: null,
    };
    const res = await GET(req({ authorization: 'Bearer test-cron-secret' }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.cron).toEqual({ maintenance: 5, notifications: 12 });
  });

  it('is not ok when maintenance has not run for over 60 minutes', async () => {
    state.runs = { data: [{ job: 'maintenance', finished_at: minutesAgo(75) }], error: null };
    const res = await GET(req({ authorization: 'Bearer test-cron-secret' }));
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ ok: false, db: 'ok', cron: { maintenance: 75 }, stale: ['maintenance'] });
  });

  it('is not ok when maintenance never ran', async () => {
    const res = await GET(req({ authorization: 'Bearer test-cron-secret' }));
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ cron: { maintenance: null }, stale: ['maintenance'] });
  });

  it('stays green before AUTO-01 creates automation_runs', async () => {
    state.runs = { data: null, error: { code: 'PGRST205', message: 'relation not found' } };
    const res = await GET(req({ authorization: 'Bearer test-cron-secret' }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.cron).toBeUndefined();
    expect(body.ok).toBe(true);
  });
});
