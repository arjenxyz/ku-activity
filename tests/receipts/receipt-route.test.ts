import { describe, expect, it, vi } from 'vitest';
import { createClient } from '@/utils/supabase/server';
import { jsonRequest, mockSession, routeParams, SESSIONS } from '../helpers';

const CLAIM = '0b8f4c1e-2d6a-4f3b-9c1e-2d6a4f3b9c1e';

function stubDb(claim: { id: string; receipt_path: string } | null, signed = { data: { signedUrl: 'https://x.supabase.co/sign/r?token=t' }, error: null as unknown }) {
  const createSignedUrl = vi.fn(async () => signed);
  const q: Record<string, unknown> = {};
  q.select = () => q;
  q.eq = () => q;
  q.maybeSingle = async () => ({ data: claim, error: null });
  vi.mocked(createClient).mockImplementation((async () => ({
    from: () => q,
    storage: { from: () => ({ createSignedUrl }) },
  })) as unknown as typeof createClient);
  return { createSignedUrl };
}

async function call(id = CLAIM) {
  const { GET } = await import('@/app/api/payments/claims/[id]/receipt/route');
  return GET(jsonRequest(`/api/payments/claims/${id}/receipt`), routeParams({ id }));
}

describe('GET /api/payments/claims/[id]/receipt', () => {
  it('admin gets a 60-second signed URL with no-store', async () => {
    mockSession(SESSIONS.admin);
    const { createSignedUrl } = stubDb({ id: CLAIM, receipt_path: 'u/r/f.pdf' });
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ url: 'https://x.supabase.co/sign/r?token=t' });
    expect(createSignedUrl).toHaveBeenCalledWith('u/r/f.pdf', 60);
  });

  it('a student who cannot see the claim (RLS) gets 404 and no URL is signed', async () => {
    mockSession(SESSIONS.otherStudent);
    const { createSignedUrl } = stubDb(null);
    const res = await call();
    expect(res.status).toBe(404);
    expect(createSignedUrl).not.toHaveBeenCalled();
  });

  it('staff are refused before any database call', async () => {
    mockSession(SESSIONS.staff);
    const { createSignedUrl } = stubDb({ id: CLAIM, receipt_path: 'u/r/f.pdf' });
    expect((await call()).status).toBe(403);
    expect(createSignedUrl).not.toHaveBeenCalled();
  });

  it('a missing storage object is 404; other storage errors are 500 without details', async () => {
    mockSession(SESSIONS.admin);
    stubDb({ id: CLAIM, receipt_path: 'u/r/f.pdf' }, { data: null as never, error: { statusCode: '404', message: 'Object not found' } });
    expect((await call()).status).toBe(404);

    stubDb({ id: CLAIM, receipt_path: 'u/r/f.pdf' }, { data: null as never, error: { statusCode: '500', message: 'internal detail' } });
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = await call();
    spy.mockRestore();
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain('internal detail');
  });

  it('rejects a non-UUID id', async () => {
    mockSession(SESSIONS.otherStudent);
    expect((await call('not-a-uuid')).status).toBe(400);
  });
});
