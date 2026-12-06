import type { Database } from '@/types/database';
import { emptyPlanning, formatFeeTry } from '@/lib/events/catalog';
import { normalizePlanning } from '@/lib/events/planning';

type PaymentStatus = Database['public']['Enums']['payment_status'];

export type RegistrationStatus = 'pending' | 'confirmed' | 'cancelled';

/**
 * One registration as read by `src/lib/data/registrations.ts` in a single query: the registration,
 * its event (with days and check cards), selections, payment (with claims) and scans.
 * Token columns are never part of it.
 */
export type RegistrationRecord = {
  id: string;
  event_id: string;
  profile_id: string;
  registration_no: string;
  logistics: unknown;
  manual_code: string | null;
  status: string;
  check_card_index: number;
  cancelled_at: string | null;
  registered_at: string;
  event: {
    id: string;
    slug: string;
    title: string;
    location: string | null;
    fee_amount: number | string | null;
    payment_iban: string | null;
    planning: unknown;
    registration_deadline: string | null;
    /** AUTO-01 (migration 012). Absent until that migration is applied. */
    payment_deadline_hours?: number | null;
    event_days?: Array<{ id: string; title: string | null; day_date: string; sort_order: number }> | null;
  } | null;
  registration_selections?: Array<{ event_day_id: string | null; event_activity_id: string | null }> | null;
  payment?: RegistrationPayment | RegistrationPayment[] | null;
  checkin_scans?: Array<{ event_day_id: string | null; scanned_at: string }> | null;
};

export type RegistrationPayment = {
  id: string;
  payment_code: string;
  status: PaymentStatus;
  note: string | null;
  amount_due: number | string;
  amount_paid: number | string;
  payment_claims?: Array<{ id: string; status: string }> | null;
};

/** PostgREST returns a one-to-one embed as an object, but older versions return a list. */
export function paymentOf(record: Pick<RegistrationRecord, 'payment'>): RegistrationPayment | null {
  const value = record.payment;
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function eventFee(record: RegistrationRecord) {
  return Number(record.event?.fee_amount) || 0;
}

/**
 * Same rule as `public.registration_fee_cleared`: a payment row clears when paid or waived;
 * without one only a free event clears.
 */
export function isFeeCleared(record: RegistrationRecord): boolean {
  const payment = paymentOf(record);
  if (payment) return payment.status === 'paid' || payment.status === 'waived';
  return eventFee(record) === 0;
}

/** Same rule as `public.cancel_registration`: money involved means only an admin can cancel. */
export function isPaymentLocked(record: RegistrationRecord): boolean {
  const payment = paymentOf(record);
  if (!payment) return false;
  return (
    payment.status === 'claimed' ||
    payment.status === 'paid' ||
    payment.status === 'partial' ||
    Number(payment.amount_paid) > 0
  );
}

function normalizeStatus(value: string): RegistrationStatus {
  return value === 'pending' || value === 'cancelled' ? value : 'confirmed';
}

function dayLabel(record: RegistrationRecord, dayId: string | null) {
  if (!dayId) return null;
  const days = [...(record.event?.event_days ?? [])].sort((a, b) => a.sort_order - b.sort_order);
  const index = days.findIndex((day) => day.id === dayId);
  if (index < 0) return null;
  return days[index]!.title?.trim() || `Gün ${index + 1}`;
}

export function attendanceLabel(record: RegistrationRecord) {
  const status = normalizeStatus(record.status);
  if (status === 'cancelled') return 'İptal';
  if (status === 'pending') return 'Bekliyor';
  const scans = [...(record.checkin_scans ?? [])].sort((a, b) => a.scanned_at.localeCompare(b.scanned_at));
  if (scans.length === 0) return 'Onaylı';
  const label = dayLabel(record, scans[scans.length - 1]!.event_day_id);
  return label ? `Katıldı · ${label}` : 'Katıldı';
}

/** "12 Mayıs 2027 14:30" in Istanbul time. */
export function formatTrDateTimeIstanbul(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Europe/Istanbul',
  });
}

/** When an unpaid registration is released automatically (AUTO-01), or null when it never is. */
export function paymentDeadlineIso(record: RegistrationRecord): string | null {
  const hours = record.event?.payment_deadline_hours;
  if (typeof hours !== 'number' || !Number.isFinite(hours) || hours <= 0) return null;
  const registeredAt = new Date(record.registered_at).getTime();
  if (Number.isNaN(registeredAt)) return null;
  return new Date(registeredAt + hours * 3_600_000).toISOString();
}

function logisticsOf(value: unknown): { transport?: string; meal?: string; note?: string } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const o = value as Record<string, unknown>;
  const pick = (key: string) => (typeof o[key] === 'string' && o[key] ? (o[key] as string) : undefined);
  return { transport: pick('transport'), meal: pick('meal'), note: pick('note') };
}

/**
 * UI shape of a registration. Pure: everything comes from `record` (read in one query), so lists
 * never trigger a query per row. Never includes token material.
 */
export function presentRegistration(record: RegistrationRecord, now: Date = new Date()) {
  const event = record.event;
  const status = normalizeStatus(record.status);
  const fee = eventFee(record);
  const pricing = event ? normalizePlanning(event.planning).pricing : emptyPlanning().pricing;
  const feeAmount = fee > 0 ? fee : pricing.feeAmount === null ? null : 0;
  const hasFee = fee > 0;
  const payment = paymentOf(record);
  const feeCleared = isFeeCleared(record);
  const needsPayment = status !== 'cancelled' && !feeCleared;
  const paymentStatus: PaymentStatus = payment?.status ?? (hasFee ? 'pending' : 'paid');
  const openClaim = (payment?.payment_claims ?? []).find((claim) => claim.status === 'awaiting_review') ?? null;
  const selections = record.registration_selections ?? [];
  const scans = record.checkin_scans ?? [];

  let statusLabel = attendanceLabel(record);
  if (needsPayment) {
    if (paymentStatus === 'claimed') statusLabel = 'İnceleniyor';
    else if (paymentStatus === 'rejected') statusLabel = 'Reddedildi';
    else statusLabel = 'Bekleniyor';
  }

  const deadline = event?.registration_deadline ?? null;
  const beforeDeadline = !deadline || now.getTime() <= new Date(deadline).getTime();
  const releaseIso = needsPayment && paymentStatus !== 'claimed' ? paymentDeadlineIso(record) : null;
  const iban = (event?.payment_iban ?? pricing.paymentIban ?? '').toUpperCase().replace(/\s+/g, ' ').trim();

  return {
    id: record.id,
    eventId: record.event_id,
    eventSlug: event?.slug ?? null,
    eventTitle: event?.title ?? 'Etkinlik',
    location: event?.location ?? '',
    registrationNo: record.registration_no,
    paymentCode: payment?.payment_code ?? null,
    paymentStatus,
    paymentNote: payment?.note?.trim() ? payment.note : null,
    openClaimId: openClaim?.id ?? null,
    manualCode: record.manual_code ?? '',
    status,
    statusLabel,
    logistics: logisticsOf(record.logistics),
    dayIds: selections.map((row) => row.event_day_id).filter((id): id is string => Boolean(id)),
    activityIds: selections.map((row) => row.event_activity_id).filter((id): id is string => Boolean(id)),
    registeredAt: record.registered_at,
    attendanceCount: new Set(scans.map((scan) => scan.event_day_id ?? '')).size,
    canShowQr: status === 'confirmed' && feeCleared,
    canCancel: status !== 'cancelled' && Boolean(event) && beforeDeadline && !isPaymentLocked(record),
    needsPayment,
    feeCleared,
    feeAmount,
    feeLabel: hasFee ? formatFeeTry(fee) : null,
    feeNotes: pricing.feeNotes || null,
    paymentIban: iban || null,
    cashPaymentEnabled: Boolean(pricing.cashPaymentEnabled),
    cashContactName: pricing.cashContactName || null,
    cashContactNote: pricing.cashContactNote || null,
    /** AUTO-01 releases the seat at this time when the fee is still unpaid. */
    paymentDeadlineIso: releaseIso,
    paymentDeadlineLabel: releaseIso ? formatTrDateTimeIstanbul(releaseIso) : null,
  };
}

export type PresentedRegistration = ReturnType<typeof presentRegistration>;
