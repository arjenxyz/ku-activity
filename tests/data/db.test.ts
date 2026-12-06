import { describe, expect, it, vi } from 'vitest';

const client = { from: vi.fn() };
vi.mock('@/utils/supabase/server', () => ({ createClient: vi.fn(async () => client) }));

describe('getDb', () => {
  it('returns the user-session server client', async () => {
    const { getDb, isUuid } = await import('@/lib/data/db');
    expect(await getDb()).toBe(client);
    expect(isUuid('0b8f4c1e-2d6a-4f3b-9c1e-2d6a4f3b9c1e')).toBe(true);
    expect(isUuid('abana-2027')).toBe(false);
  });
});
