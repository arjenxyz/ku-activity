import { describe, expect, it } from 'vitest';
import { emptyPlanning, normalizePlanning } from '@/lib/events/planning';

describe('normalizePlanning', () => {
  it('returns defaults for missing or non-object input', () => {
    expect(normalizePlanning(undefined)).toEqual(emptyPlanning());
    expect(normalizePlanning(null)).toEqual(emptyPlanning());
    expect(normalizePlanning('x')).toEqual(emptyPlanning());
    expect(normalizePlanning({})).toEqual(emptyPlanning());
  });

  it('coerces types and drops invalid values', () => {
    const result = normalizePlanning({
      pricing: { feeAmount: '850', paymentIban: ' tr33  0006 ', cashPaymentEnabled: 1, includes: ['Ulaşım', '', 3] },
      transport: { feeAmount: 'abc', feeBearer: 'hacker' },
      accommodation: { nights: '' },
      meals: [{ dayIndex: -3.7, slot: 'brunch', providedBy: 'sponsor', menu: '  Pilav ' }],
      team: { organizers: [{ name: '' }, { name: 'Ali', role: 'Lider' }] },
      sponsors: [{ name: '' }, { name: 'Sponsor A', url: 'https://example.test' }],
      meetingPoint: '  Etkinlik salonu önü ',
    });
    expect(result.pricing.feeAmount).toBe(850);
    expect(result.pricing.currency).toBe('TRY');
    expect(result.pricing.paymentIban).toBe('TR33 0006');
    expect(result.pricing.cashPaymentEnabled).toBe(true);
    expect(result.pricing.includes).toEqual(['Ulaşım']);
    expect(result.transport.feeAmount).toBeNull();
    expect(result.transport.feeBearer).toBe('none');
    expect(result.accommodation.nights).toBeNull();
    expect(result.meals).toEqual([{ dayIndex: 0, slot: 'lunch', providedBy: 'sponsor', menu: 'Pilav', notes: '' }]);
    expect(result.team.organizers).toEqual([{ name: 'Ali', role: 'Lider' }]);
    expect(result.sponsors).toEqual([{ name: 'Sponsor A', contribution: '', url: 'https://example.test' }]);
    expect(result.meetingPoint).toBe('Etkinlik salonu önü');
  });
});
