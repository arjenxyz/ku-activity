import { describe, expect, it } from 'vitest';
import { presentRegistration } from '@/lib/registrations/present';
import { DAY_1, DAY_2, eventRow, record } from './fake-db';

const PAID_EVENT = eventRow({
  fee_amount: 850,
  payment_iban: 'tr33 0006  1005',
  planning: { pricing: { feeAmount: 850, feeNotes: '7 gün içinde', cashPaymentEnabled: true, cashContactName: 'Lojistik' } },
});

function payment(status: string, extra: Record<string, unknown> = {}) {
  return {
    id: 'pay-1',
    payment_code: 'ABN-PAY-1',
    status: status as never,
    note: '',
    amount_due: 850,
    amount_paid: status === 'paid' ? 850 : 0,
    payment_claims: [],
    ...extra,
  };
}

const NOW = new Date('2027-04-02T09:00:00.000Z');

describe('presentRegistration', () => {
  it('free event: cleared, QR shown, no payment needed', () => {
    const out = presentRegistration(record(), NOW);
    expect(out).toMatchObject({
      status: 'confirmed',
      statusLabel: 'Onaylı',
      feeCleared: true,
      needsPayment: false,
      canShowQr: true,
      canCancel: true,
      paymentStatus: 'paid',
      paymentCode: null,
      feeLabel: null,
      eventSlug: 'abana-gezisi',
      dayIds: [DAY_1],
      activityIds: [],
      logistics: { transport: 'otobus' },
    });
  });

  it('fee pending: needs payment, no QR, "Bekleniyor"', () => {
    const out = presentRegistration(record({ event: PAID_EVENT, payment: payment('pending') }), NOW);
    expect(out).toMatchObject({
      statusLabel: 'Bekleniyor',
      needsPayment: true,
      canShowQr: false,
      canCancel: true,
      paymentStatus: 'pending',
      paymentCode: 'ABN-PAY-1',
      feeAmount: 850,
      paymentIban: 'TR33 0006 1005',
      cashPaymentEnabled: true,
      cashContactName: 'Lojistik',
      feeNotes: '7 gün içinde',
    });
    expect(out.feeLabel).toContain('850');
  });

  it('claimed: "İnceleniyor", open claim id, cannot cancel (payment lock)', () => {
    const out = presentRegistration(
      record({
        event: PAID_EVENT,
        payment: payment('claimed', { payment_claims: [{ id: 'c-old', status: 'rejected' }, { id: 'c-1', status: 'awaiting_review' }] }),
      }),
      NOW
    );
    expect(out).toMatchObject({ statusLabel: 'İnceleniyor', openClaimId: 'c-1', canCancel: false, canShowQr: false });
  });

  it('rejected: "Reddedildi" with the note', () => {
    const out = presentRegistration(record({ event: PAID_EVENT, payment: payment('rejected', { note: 'Tutar eksik' }) }), NOW);
    expect(out).toMatchObject({ statusLabel: 'Reddedildi', paymentNote: 'Tutar eksik', needsPayment: true, canCancel: true });
  });

  it('paid and waived: cleared, QR shown; paid cannot be cancelled by the student', () => {
    const paid = presentRegistration(record({ event: PAID_EVENT, payment: payment('paid') }), NOW);
    expect(paid).toMatchObject({ feeCleared: true, needsPayment: false, canShowQr: true, canCancel: false, statusLabel: 'Onaylı' });
    const waived = presentRegistration(record({ event: PAID_EVENT, payment: payment('waived') }), NOW);
    expect(waived).toMatchObject({ feeCleared: true, canShowQr: true, canCancel: true });
  });

  it('accepts the payment embed as a one-element list too', () => {
    const out = presentRegistration(record({ event: PAID_EVENT, payment: [payment('paid')] }), NOW);
    expect(out.feeCleared).toBe(true);
  });

  it('paid event without a payment row is not cleared (same as registration_fee_cleared)', () => {
    const out = presentRegistration(record({ event: PAID_EVENT, payment: null }), NOW);
    expect(out).toMatchObject({ feeCleared: false, needsPayment: true, paymentStatus: 'pending' });
  });

  it('cancelled: "İptal", no QR, no cancel, no payment needed', () => {
    const out = presentRegistration(
      record({ status: 'cancelled', cancelled_at: NOW.toISOString(), event: PAID_EVENT, payment: payment('pending') }),
      NOW
    );
    expect(out).toMatchObject({ status: 'cancelled', statusLabel: 'İptal', canShowQr: false, canCancel: false, needsPayment: false });
  });

  it('cannot cancel after the registration deadline', () => {
    const out = presentRegistration(record({ event: eventRow({ registration_deadline: '2027-04-01T00:00:00Z' }) }), NOW);
    expect(out.canCancel).toBe(false);
  });

  it('attendance: label uses the day of the latest scan, count is per day', () => {
    const out = presentRegistration(
      record({
        checkin_scans: [
          { event_day_id: DAY_2, scanned_at: '2027-05-13T08:00:00Z' },
          { event_day_id: DAY_1, scanned_at: '2027-05-12T08:00:00Z' },
          { event_day_id: DAY_1, scanned_at: '2027-05-12T09:00:00Z' },
        ],
      }),
      NOW
    );
    expect(out.statusLabel).toBe('Katıldı · Gün 2');
    expect(out.attendanceCount).toBe(2);
  });

  it('payment deadline (AUTO-01 column) is shown only while the fee is unpaid', () => {
    const event = { ...PAID_EVENT, payment_deadline_hours: 72 };
    const pending = presentRegistration(record({ event, payment: payment('pending') }), NOW);
    expect(pending.paymentDeadlineIso).toBe('2027-04-04T09:00:00.000Z');
    expect(pending.paymentDeadlineLabel).toMatch(/4 Nisan 2027.*12:00/);
    expect(presentRegistration(record({ event, payment: payment('paid') }), NOW).paymentDeadlineIso).toBeNull();
    expect(presentRegistration(record({ event: PAID_EVENT, payment: payment('pending') }), NOW).paymentDeadlineIso).toBeNull();
  });

  it('never exposes token material', () => {
    const out = presentRegistration(record({ checkin_token_encrypted: 'secret-blob' } as never), NOW);
    expect(JSON.stringify(out)).not.toMatch(/secret-blob|token/i);
  });
});
