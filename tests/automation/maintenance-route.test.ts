import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const run = vi.fn();
vi.mock('@/lib/automation/maintenance', () => ({
  createSupabaseMaintenanceStore: () => ({ run }),
}));

const { GET } = await import('@/app/api/cron/maintenance/route');

function req(auth?: string) {
  return new Request('https://bulusuruz.example/api/cron/maintenance', {
    headers: auth ? { authorization: auth } : {},
  });
}

describe('GET /api/cron/maintenance', () => {
  beforeEach(() => {
    vi.stubEnv('CRON_SECRET', 'test-cron-secret');
    run.mockReset();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('rejects a request without the secret and never runs the job', async () => {
    const res = await GET(req());
    expect(res.status).toBe(401);
    const wrong = await GET(req('Bearer nope'));
    expect(wrong.status).toBe(401);
    expect(run).not.toHaveBeenCalled();
  });

  it('runs run_maintenance once and returns its summary', async () => {
    run.mockResolvedValue({ ok: true, registration_closed: 1, unpaid_cancelled: 2, hooks: {} });
    const res = await GET(req('Bearer test-cron-secret'));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = await res.json();
    expect(body).toMatchObject({ ok: true, registration_closed: 1, unpaid_cancelled: 2 });
    expect(typeof body.durationMs).toBe('number');
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('reports a failing step as ok=false with 200 so other steps are not retried blindly', async () => {
    run.mockResolvedValue({ ok: false, errors: { 'hook:x': 'boom' } });
    const res = await GET(req('Bearer test-cron-secret'));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: false, errors: { 'hook:x': 'boom' } });
  });

  it('returns a generic 500 when the database call fails, without leaking the message', async () => {
    run.mockRejectedValue(new Error('run_maintenance: password=secret'));
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await GET(req('Bearer test-cron-secret'));
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(text).toContain('MAINTENANCE_FAILED');
    expect(text).not.toContain('secret');
    spy.mockRestore();
  });
});
