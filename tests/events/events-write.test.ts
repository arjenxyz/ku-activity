import { describe, expect, it } from 'vitest';
import { istanbulDate, normalizePrefix, saveEvent, toSavePayload, uniqueSlug } from '@/lib/data/events-write';
import { ACT_1, CARD_1, DAY_1, DAY_2, EVENT_ID, fakeDb, formBody } from './fake-db';

describe('istanbulDate', () => {
  it('keeps the Istanbul calendar date for 00:30 local time (21:30 UTC the day before)', () => {
    expect(istanbulDate('2027-05-12T21:30:00.000Z')).toBe('2027-05-13');
  });
  it('does not shift 23:30 local time', () => {
    expect(istanbulDate('2027-05-12T20:30:00.000Z')).toBe('2027-05-12');
  });
  it('reads a +03:00 midnight as that day', () => {
    expect(istanbulDate('2027-05-12T00:00:00+03:00')).toBe('2027-05-12');
  });
  it('keeps a plain date and rejects garbage', () => {
    expect(istanbulDate('2027-05-12')).toBe('2027-05-12');
    expect(istanbulDate('yarın')).toBeNull();
  });
});

describe('toSavePayload', () => {
  it('maps the form body to the admin_save_event payload', () => {
    const result = toSavePayload(formBody());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const p = result.value;
    expect(p).toMatchObject({
      title: 'Abana Gezisi',
      location: 'Abana',
      starts_at: '2027-05-12T06:00:00.000Z',
      ends_at: '2027-05-13T15:00:00.000Z',
      capacity: 120,
      status: 'registration_open',
      registration_deadline: '2027-05-01T20:59:00.000Z',
      registration_prefix: 'ABN-2027',
      fee_amount: 850,
      payment_iban: 'TR33 0006 1005',
    });
    expect(p.days).toEqual([
      { title: 'Gün 1', day_date: '2027-05-12', sort_order: 0 },
      { title: 'Gün 2', day_date: '2027-05-13', sort_order: 1 },
    ]);
    expect(p.activities).toEqual([
      { day_index: 0, title: 'Kalkış', starts_at_label: '08:00', sort_order: 0 },
      { day_index: 0, title: 'Sahil yürüyüşü', starts_at_label: '15:00', sort_order: 1 },
      { day_index: 1, title: 'Dönüş', starts_at_label: null, sort_order: 2 },
    ]);
    expect(p.check_cards).toEqual([
      { name: 'Otobüs', sort_order: 0 },
      { name: 'Etkinlik alanı', sort_order: 1 },
    ]);
    expect(p).not.toHaveProperty('slug');
    expect(p).not.toHaveProperty('assigned_to_staff');
  });

  it('a day at 00:30 Istanbul time keeps its local date', () => {
    const result = toSavePayload(formBody({ days: [{ label: 'Gece', dateIso: '2027-05-12T21:30:00.000Z' }], activities: [] }));
    expect(result.ok && result.value.days[0].day_date).toBe('2027-05-13');
  });

  it('keeps existing ids so registrations and scans stay attached', () => {
    const result = toSavePayload(
      formBody({
        days: [
          { id: DAY_1, label: 'Gün 1', dateIso: '2027-05-12T06:00:00.000Z' },
          { id: DAY_2, label: 'Gün 2', dateIso: '2027-05-13T06:00:00.000Z' },
        ],
        activities: [{ id: ACT_1, dayIndex: 1, title: 'Kalkış', startsAt: '08:00' }, { dayIndex: 0, title: 'Yeni' }],
        checkCards: [{ id: CARD_1, name: 'Otobüs' }, { id: '', name: 'Yeni kart' }],
      })
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.days.map((d) => d.id)).toEqual([DAY_1, DAY_2]);
    expect(result.value.activities[0]).toMatchObject({ id: ACT_1, day_index: 1 });
    expect(result.value.activities[1]).not.toHaveProperty('id');
    expect(result.value.check_cards[0]).toMatchObject({ id: CARD_1 });
    expect(result.value.check_cards[1]).not.toHaveProperty('id');
  });

  it('drops non-uuid ids instead of sending them to the database', () => {
    const result = toSavePayload(formBody({ checkCards: [{ id: 'cc-1', name: 'Giriş' }] }));
    expect(result.ok && result.value.check_cards[0]).toEqual({ name: 'Giriş', sort_order: 0 });
  });

  it('a null fee becomes 0', () => {
    const result = toSavePayload(formBody({ planning: { pricing: { feeAmount: null } } }));
    expect(result.ok && result.value.fee_amount).toBe(0);
  });

  it('falls back to the start time for a day without a date and for the deadline', () => {
    const result = toSavePayload(
      formBody({ registrationDeadlineIso: '', days: [{ label: '', dateIso: '' }], activities: [] })
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.days[0]).toEqual({ title: 'Gün 1', day_date: '2027-05-12', sort_order: 0 });
    expect(result.value.registration_deadline).toBe('2027-05-12T06:00:00.000Z');
  });

  it.each([
    ['empty title', { title: '' }],
    ['long title', { title: 'x'.repeat(201) }],
    ['long description', { description: 'x'.repeat(2001) }],
    ['long location', { location: 'x'.repeat(301) }],
    ['capacity 0', { capacity: 0 }],
    ['capacity 10001', { capacity: 10001 }],
    ['fractional capacity', { capacity: 1.5 }],
    ['fee above limit', { planning: { pricing: { feeAmount: 100001 } } }],
    ['negative fee', { planning: { pricing: { feeAmount: -1 } } }],
    ['short prefix', { registrationPrefix: 'A' }],
    ['long prefix', { registrationPrefix: 'ABCDEFGHIJK' }],
    ['prefix with symbols', { registrationPrefix: 'AB$1' }],
    ['ends before start', { endsAtIso: '2027-05-11T06:00:00.000Z' }],
    ['no days', { days: [] }],
    [
      'two days on the same date',
      {
        days: [
          { label: 'Gün 1', dateIso: '2027-05-12T06:00:00.000Z' },
          { label: 'Gün 2', dateIso: '2027-05-12T06:00:00.000Z' },
        ],
        activities: [],
      },
    ],
    [
      'two days without a date (both fall back to the start)',
      { days: [{ label: 'Gün 1', dateIso: '' }, { label: 'Gün 2', dateIso: '' }], activities: [] },
    ],
    ['activity on a missing day', { activities: [{ dayIndex: 5, title: 'x' }] }],
    ['unknown status', { status: 'deleted' }],
  ])('rejects %s', (_name, overrides) => {
    const result = toSavePayload(formBody(overrides));
    expect(result.ok).toBe(false);
  });

  it('names both days when two program days share a date', () => {
    const result = toSavePayload(
      formBody({
        days: [
          { label: 'Gün 1', dateIso: '2027-05-12T06:00:00.000Z' },
          { label: 'Gün 2', dateIso: '2027-05-13T06:00:00.000Z' },
          { label: 'Gün 3', dateIso: '2027-05-12T15:00:00.000Z' },
        ],
        activities: [],
      })
    );
    expect(result).toEqual({
      ok: false,
      error: '1. gün ile 3. gün aynı tarihte. Her program gününe farklı bir tarih ver.',
    });
  });

  it('compares day dates in Istanbul time, not UTC', () => {
    // 21:30 UTC on the 12th is 00:30 on the 13th in Istanbul: a different day from the 12th.
    const result = toSavePayload(
      formBody({
        days: [
          { label: 'Gün 1', dateIso: '2027-05-12T06:00:00.000Z' },
          { label: 'Gece', dateIso: '2027-05-12T21:30:00.000Z' },
        ],
        activities: [],
      })
    );
    expect(result.ok && result.value.days.map((d) => d.day_date)).toEqual(['2027-05-12', '2027-05-13']);
  });

  it('accepts the limits exactly', () => {
    expect(toSavePayload(formBody({ capacity: 1 })).ok).toBe(true);
    expect(toSavePayload(formBody({ capacity: 10000 })).ok).toBe(true);
    expect(toSavePayload(formBody({ title: 'x'.repeat(200) })).ok).toBe(true);
    expect(toSavePayload(formBody({ planning: { pricing: { feeAmount: 100000 } } })).ok).toBe(true);
    expect(toSavePayload(formBody({ status: 'draft' })).ok).toBe(true);
  });

  it('folds Turkish letters in the prefix', () => {
    expect(normalizePrefix('çşi-2027')).toBe('CSI-2027');
    expect(toSavePayload(formBody({ registrationPrefix: 'çay-27' })).ok).toBe(true);
  });
});

describe('uniqueSlug', () => {
  it('returns the base when free', async () => {
    const { db } = fakeDb({ tables: { events: { data: [], error: null } } });
    expect(await uniqueSlug(db, 'abana-gezisi')).toBe('abana-gezisi');
  });

  it('appends -2, -3… on collision', async () => {
    const { db } = fakeDb({
      tables: { events: { data: [{ slug: 'abana-gezisi' }, { slug: 'abana-gezisi-2' }], error: null } },
    });
    expect(await uniqueSlug(db, 'abana-gezisi')).toBe('abana-gezisi-3');
  });
});

describe('saveEvent', () => {
  it('creates with a slug and a null id', async () => {
    const { db, rpc } = fakeDb({ rpc: { admin_save_event: { data: EVENT_ID, error: null } } });
    const result = await saveEvent(db, null, formBody());
    expect(result).toEqual({ ok: true, value: { id: EVENT_ID } });
    const [name, args] = rpc.mock.calls[0] as [string, { p_event_id: string | null; p_payload: { slug: string } }];
    expect(name).toBe('admin_save_event');
    expect(args.p_event_id).toBeNull();
    expect(args.p_payload.slug).toMatch(/^abana-gezisi-[a-z0-9]+$/);
  });

  it('updates without touching the slug', async () => {
    const { db, rpc } = fakeDb({ rpc: { admin_save_event: { data: EVENT_ID, error: null } } });
    await saveEvent(db, EVENT_ID, formBody());
    const args = rpc.mock.calls[0][1] as { p_event_id: string; p_payload: Record<string, unknown> };
    expect(args.p_event_id).toBe(EVENT_ID);
    expect(args.p_payload).not.toHaveProperty('slug');
  });

  it('throws RPC errors for dataErrorResponse', async () => {
    const error = { code: 'P0001', message: 'FEE_LOCKED' };
    const { db } = fakeDb({ rpc: { admin_save_event: { data: null, error } } });
    await expect(saveEvent(db, EVENT_ID, formBody())).rejects.toBe(error);
  });
});
