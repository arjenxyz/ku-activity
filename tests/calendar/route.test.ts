import { afterEach, describe, expect, it, vi } from 'vitest';
import { createClient } from '@/utils/supabase/server';
import { routeParams } from '../helpers';
import { GET } from '@/app/etkinlikler/[id]/calendar.ics/route';
import { EVENT_ID, fakeDb } from '../events/fake-db';

const ROW = {
  id: EVENT_ID,
  slug: 'abana-gezisi',
  title: 'Abana Gezisi',
  description: 'Deniz, kum, güneş',
  location: 'Abana',
  starts_at: '2027-05-12T06:00:00+00:00',
  ends_at: '2027-05-12T15:00:00+00:00',
  capacity: 120,
  status: 'registration_open',
  registration_deadline: null,
  registration_prefix: 'ABN-2027',
  registration_seq: 0,
  fee_amount: 850,
  payment_iban: 'TR00 0000 0000 0000 0000 0000 00',
  planning: {},
  created_at: '',
  updated_at: '',
  created_by: null,
  event_days: [],
  event_activities: [],
  event_check_cards: [],
};

function useRow(row: Record<string, unknown> | null) {
  const fake = fakeDb({
    tables: { events: { data: row ? [row] : [], error: null } },
    rpc: { event_seat_counts: { data: [], error: null } },
  });
  vi.mocked(createClient).mockImplementation((async () => fake.db) as unknown as typeof createClient);
}

const request = (id: string) => new Request(`http://localhost/etkinlikler/${id}/calendar.ics`);

afterEach(() => {
  vi.mocked(createClient).mockReset();
  vi.unstubAllEnvs();
});

describe('GET /etkinlikler/[id]/calendar.ics', () => {
  it('returns an attachment for a public event', async () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://bulusuruz.example');
    useRow(ROW);
    const res = await GET(request('abana-gezisi'), routeParams({ id: 'abana-gezisi' }));
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/calendar; charset=utf-8');
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="abana-gezisi.ics"');
    expect(res.headers.get('cache-control')).toContain('max-age=300');
    const body = await res.text();
    expect(body).toContain(`UID:${EVENT_ID}-1@bulusuruz.example`);
    expect(body).toContain('DTSTART;TZID=Europe/Istanbul:20270512T090000');
    expect(body).toContain('URL:https://bulusuruz.example/etkinlikler/abana-gezisi');
    // Only public fields: no IBAN, fee or registration prefix.
    expect(body).not.toMatch(/TR00|850|ABN-2027/);
  });

  it.each(['draft', 'archived'])('returns 404 for a %s event', async (status) => {
    useRow({ ...ROW, status });
    const res = await GET(request('abana-gezisi'), routeParams({ id: 'abana-gezisi' }));
    expect(res.status).toBe(404);
  });

  it('returns 404 when the event does not exist (or RLS hides it)', async () => {
    useRow(null);
    const res = await GET(request('yok'), routeParams({ id: 'yok' }));
    expect(res.status).toBe(404);
  });
});
