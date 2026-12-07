import * as React from 'react';
import RegistrationConfirmed from '@/emails/registration-confirmed';
import PaymentDue from '@/emails/payment-due';
import PaymentReminder from '@/emails/payment-reminder';
import PaymentConfirmed from '@/emails/payment-confirmed';
import PaymentRejected from '@/emails/payment-rejected';
import PaymentWaived from '@/emails/payment-waived';
import RegistrationCancelled from '@/emails/registration-cancelled';
import RefundCompleted from '@/emails/refund-completed';
import EventReminder from '@/emails/event-reminder';
import EventChanged, { changeSummary, type EventSnapshot } from '@/emails/event-changed';
import EventCancelled from '@/emails/event-cancelled';
import WaitlistSeatOpen from '@/emails/waitlist-seat-open';
import WaitlistPromoted from '@/emails/waitlist-promoted';
import OpsAlert, { type OpsAlertKind } from '@/emails/ops-alert';
import type { CommonProps, EmailEvent } from '@/emails/types';
import { firstName, formatMoney, formatTime, relativeDay, type EmailLocale } from './format';
import { capitalize } from '@/emails/event-reminder';
import type { UnsubscribeCategory } from './links';

export const NOTIFICATION_KINDS = [
  'registration_confirmed',
  'payment_due',
  'payment_reminder',
  'payment_confirmed',
  'payment_rejected',
  'payment_waived',
  'registration_cancelled',
  'refund_completed',
  'event_reminder_24h',
  'event_reminder_2h',
  'event_changed',
  'event_cancelled',
  'waitlist_seat_open',
  'ops_alert',
] as const;

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export function isNotificationKind(value: unknown): value is NotificationKind {
  return typeof value === 'string' && (NOTIFICATION_KINDS as readonly string[]).includes(value);
}

/** Kapatılabilen türler ve hangi tercihle kapandıkları. Geri kalanı işlemsel e-postadır. */
export const OPTIONAL_KIND_CATEGORY: Partial<Record<NotificationKind, UnsubscribeCategory>> = {
  payment_reminder: 'reminders',
  event_reminder_24h: 'reminders',
  event_reminder_2h: 'reminder_2h',
  event_changed: 'event_updates',
};

/** Admin önizleme listesinde ve dokümanda görünen kısa açıklamalar */
export const KIND_LABELS: Record<NotificationKind, string> = {
  registration_confirmed: 'Kayıt onayı (ücretsiz etkinlik)',
  payment_due: 'Kayıt alındı, ödeme bekleniyor',
  payment_reminder: 'Ödeme hatırlatması (48 saat sonra, bir kez)',
  payment_confirmed: 'Ödeme onaylandı / elden teslim alındı',
  payment_rejected: 'Dekont reddedildi, yeniden yükle',
  payment_waived: 'Ücret muafiyeti',
  registration_cancelled: 'Kayıt iptali (admin iptali veya iade)',
  refund_completed: 'İade tamamlandı',
  event_reminder_24h: 'Etkinlik hatırlatması (24 saat)',
  event_reminder_2h: 'Etkinlik hatırlatması (2 saat)',
  event_changed: 'Saat / yer değişikliği',
  event_cancelled: 'Etkinlik iptali',
  waitlist_seat_open: 'Bekleme listesinden otomatik kayıt (sıra geldi)',
  ops_alert: 'Adminlere: ücretsiz kota sınırına yaklaşıldı (haftada en fazla bir)',
};

type Json = Record<string, unknown>;

function obj(value: unknown): Json {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : {};
}
function str(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}
function num(value: unknown): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(n) ? n : 0;
}

export type RenderContext = {
  locale: EmailLocale;
  baseUrl: string;
  fullName: string | null;
  preferencesUrl: string | null;
  unsubscribeUrl: string | null;
  now?: Date;
};

export type BuiltEmail = {
  subject: string;
  element: React.ReactElement;
};

function eventFrom(payload: Json, baseUrl: string): EmailEvent {
  const event = obj(payload.event);
  const slug = str(event.slug);
  return {
    title: str(event.title) ?? 'Etkinlik',
    startsAt: str(event.starts_at) ?? new Date().toISOString(),
    endsAt: str(event.ends_at),
    location: str(event.location),
    url: slug ? `${baseUrl}/etkinlikler/${encodeURIComponent(slug)}` : `${baseUrl}/etkinlikler`,
  };
}

function snapshot(value: unknown): EventSnapshot {
  const o = obj(value);
  return {
    startsAt: str(o.starts_at) ?? '',
    endsAt: str(o.ends_at),
    location: str(o.location),
  };
}

/** Konu satırları kısa tutulur; önemli bilgi başta, etkinlik adı sonda. */
export function buildEmail(kind: NotificationKind, rawPayload: unknown, ctx: RenderContext): BuiltEmail {
  const payload = obj(rawPayload);
  const payment = obj(payload.payment);
  const event = eventFrom(payload, ctx.baseUrl);
  const registrationNo = str(payload.registration_no) ?? '';
  const locale = ctx.locale;
  const tr = locale === 'tr';
  const common: CommonProps = {
    locale,
    name: firstName(ctx.fullName),
    baseUrl: ctx.baseUrl,
    preferencesUrl: ctx.preferencesUrl,
    unsubscribeUrl: OPTIONAL_KIND_CATEGORY[kind] ? ctx.unsubscribeUrl : null,
  };
  const urls = {
    qr: `${ctx.baseUrl}/qr`,
    registrations: `${ctx.baseUrl}/kayitlarim`,
    events: `${ctx.baseUrl}/etkinlikler`,
  };

  switch (kind) {
    case 'registration_confirmed':
      return {
        subject: tr ? `Yerin ayrıldı: ${event.title}` : `Your spot is saved: ${event.title}`,
        element: <RegistrationConfirmed {...common} event={event} registrationNo={registrationNo} qrUrl={urls.qr} />,
      };
    case 'payment_due':
      return {
        subject: tr
          ? `Kaydın alındı, ödeme adımı seni bekliyor: ${event.title}`
          : `You're registered, payment is the last step: ${event.title}`,
        element: (
          <PaymentDue
            {...common}
            event={event}
            registrationNo={registrationNo}
            amountDue={num(payment.amount_due)}
            paymentCode={str(payment.payment_code) ?? ''}
            iban={str(payment.iban)}
            registrationsUrl={urls.registrations}
          />
        ),
      };
    case 'payment_reminder':
      return {
        subject: tr ? `Ödemen henüz görünmüyor: ${event.title}` : `We can't see your payment yet: ${event.title}`,
        element: (
          <PaymentReminder
            {...common}
            event={event}
            registrationNo={registrationNo}
            amountDue={num(payment.amount_due)}
            paymentCode={str(payment.payment_code) ?? ''}
            iban={str(payment.iban)}
            previouslyRejected={payment.status === 'rejected'}
            registrationsUrl={urls.registrations}
          />
        ),
      };
    case 'payment_confirmed': {
      const method = payment.method === 'cash' ? 'cash' : payment.method === 'transfer' ? 'transfer' : null;
      return {
        subject: tr
          ? method === 'cash'
            ? `Elden ödemen teslim alındı, QR kodun hazır: ${event.title}`
            : `Ödemen onaylandı, QR kodun hazır: ${event.title}`
          : method === 'cash'
            ? `Cash payment received, your QR code is ready: ${event.title}`
            : `Payment approved, your QR code is ready: ${event.title}`,
        element: (
          <PaymentConfirmed
            {...common}
            event={event}
            registrationNo={registrationNo}
            amountPaid={num(payment.amount_paid)}
            method={method}
            receivedBy={str(payment.received_by)}
            qrUrl={urls.qr}
          />
        ),
      };
    }
    case 'payment_rejected':
      return {
        subject: tr
          ? `Dekontunu onaylayamadık, yeniden yükleyebilir misin? ${event.title}`
          : `We couldn't approve your receipt, can you upload it again? ${event.title}`,
        element: (
          <PaymentRejected
            {...common}
            event={event}
            registrationNo={registrationNo}
            reason={str(payment.reason)}
            amountDue={num(payment.amount_due)}
            paymentCode={str(payment.payment_code) ?? ''}
            iban={str(payment.iban)}
            registrationsUrl={urls.registrations}
          />
        ),
      };
    case 'payment_waived':
      return {
        subject: tr ? `Ücretin muaf tutuldu, QR kodun hazır: ${event.title}` : `Your fee was waived, your QR code is ready: ${event.title}`,
        element: (
          <PaymentWaived {...common} event={event} registrationNo={registrationNo} note={str(payment.note)} qrUrl={urls.qr} />
        ),
      };
    case 'registration_cancelled': {
      const refundPending = payload.refund_pending === true;
      return {
        subject: tr
          ? `Kaydın iptal edildi${refundPending ? ', iaden başlatıldı' : ''}: ${event.title}`
          : `Registration cancelled${refundPending ? ', refund started' : ''}: ${event.title}`,
        element: (
          <RegistrationCancelled
            {...common}
            event={event}
            registrationNo={registrationNo}
            byAdmin={payload.by_admin === true}
            paymentTimeoutHours={payload.reason === 'payment_timeout' ? num(payload.payment_deadline_hours) || null : null}
            refundPending={refundPending}
            amountPaid={num(payload.amount_paid)}
            eventsUrl={urls.events}
          />
        ),
      };
    }
    case 'refund_completed':
      return {
        subject: tr
          ? `${formatMoney(num(payment.amount_paid), locale)} iaden yapıldı: ${event.title}`
          : `Your ${formatMoney(num(payment.amount_paid), locale)} refund has been sent: ${event.title}`,
        element: (
          <RefundCompleted
            {...common}
            event={event}
            registrationNo={registrationNo}
            amount={num(payment.amount_paid)}
            note={str(payment.note)}
          />
        ),
      };
    case 'event_reminder_24h':
    case 'event_reminder_2h': {
      const soon = kind === 'event_reminder_2h';
      const paymentStatus = str(payload.payment_status);
      const paymentPending = paymentStatus !== null && !['paid', 'waived'].includes(paymentStatus);
      const time = formatTime(event.startsAt, locale);
      const day = relativeDay(event.startsAt, ctx.now, locale);
      return {
        subject: tr
          ? soon
            ? `Birazdan başlıyor, saat ${time}: ${event.title}`
            : `${capitalize(day, 'tr')}, saat ${time}: ${event.title}`
          : soon
            ? `Starting soon, at ${time}: ${event.title}`
            : `${capitalize(day, 'en')} at ${time}: ${event.title}`,
        element: (
          <EventReminder
            {...common}
            window={soon ? '2h' : '24h'}
            event={event}
            registrationNo={registrationNo}
            paymentPending={paymentPending}
            amountDue={paymentPending ? num(payment.amount_due) || null : null}
            qrUrl={urls.qr}
            registrationsUrl={urls.registrations}
            now={ctx.now}
          />
        ),
      };
    }
    case 'event_changed': {
      const before = snapshot(payload.old);
      const after = snapshot(payload.new);
      return {
        subject: `${event.title}: ${changeSummary(before, after, locale)}`,
        element: <EventChanged {...common} event={event} registrationNo={registrationNo} before={before} after={after} />,
      };
    }
    case 'event_cancelled':
      return {
        subject: tr ? `İptal: ${event.title}` : `Cancelled: ${event.title}`,
        element: (
          <EventCancelled
            {...common}
            event={event}
            registrationNo={registrationNo}
            refundExpected={payload.refund_expected === true}
            eventsUrl={urls.events}
          />
        ),
      };
    case 'waitlist_seat_open':
      // WAIT-01 (migration 015): the seat is given automatically; payload.promoted = true.
      if (payload.promoted === true) {
        const hasPayment = num(payment.amount_due) > 0;
        return {
          subject: tr ? `Sıra sana geldi, kaydın yapıldı: ${event.title}` : `It's your turn, you're registered: ${event.title}`,
          element: (
            <WaitlistPromoted
              {...common}
              event={event}
              registrationNo={registrationNo}
              payBy={str(payload.hold_until)}
              payment={
                hasPayment
                  ? { amountDue: num(payment.amount_due), paymentCode: str(payment.payment_code) ?? '', iban: str(payment.iban) }
                  : null
              }
              registrationsUrl={urls.registrations}
              qrUrl={urls.qr}
            />
          ),
        };
      }
      return {
        subject: tr ? `Bir yer açıldı: ${event.title}` : `A spot opened up: ${event.title}`,
        element: (
          <WaitlistSeatOpen
            {...common}
            event={event}
            holdUntil={str(payload.hold_until)}
            claimUrl={str(payload.claim_url) ?? event.url}
          />
        ),
      };
    case 'ops_alert': {
      const alert: OpsAlertKind =
        payload.alert === 'storage_size' || payload.alert === 'email_budget' ? payload.alert : 'database_size';
      const subjects: Record<OpsAlertKind, [string, string]> = {
        database_size: ['Veritabanı dolmaya yaklaşıyor', 'The database is filling up'],
        storage_size: ['Dosya alanı dolmaya yaklaşıyor', 'File storage is filling up'],
        email_budget: ['Günlük e-posta hakkı sık doluyor', 'The daily e-mail allowance keeps running out'],
      };
      return {
        subject: `${tr ? 'Sistem uyarısı' : 'System alert'}: ${subjects[alert][tr ? 0 : 1]}`,
        element: (
          <OpsAlert
            {...common}
            alert={alert}
            databaseBytes={num(payload.database_bytes)}
            databaseAlertBytes={num(payload.database_alert_bytes)}
            storageBytes={num(payload.storage_bytes)}
            storageAlertBytes={num(payload.storage_alert_bytes)}
            emailFullDays={num(payload.email_full_days)}
            emailDailyLimit={num(payload.email_daily_limit)}
            adminUrl={`${ctx.baseUrl}/admin`}
          />
        ),
      };
    }
    default: {
      const never: never = kind;
      throw new Error(`Bilinmeyen bildirim türü: ${String(never)}`);
    }
  }
}

/** Önizleme ve testler için, veritabanındaki payload biçiminde örnek veriler. */
export function samplePayload(kind: NotificationKind): Json {
  const event = {
    title: 'Kapadokya Gün Batımı Gezisi',
    slug: 'kapadokya-gezisi',
    starts_at: '2027-04-17T06:30:00+00:00',
    ends_at: '2027-04-17T19:00:00+00:00',
    starts_at_epoch: 1807944600,
    location: 'Otogar, 3 numaralı peron',
  };
  const base = { event, registration_no: 'KPD-000184' };
  const pay = { amount_due: 1250, payment_code: 'KPD-7F3A', iban: 'TR120006400000112345678901' };
  switch (kind) {
    case 'registration_confirmed':
      return { event: { ...event, title: 'Kahve ve Tanışma Buluşması', slug: 'kahve', location: 'Kütüphane bahçesi', ends_at: '2027-04-17T08:30:00+00:00' }, registration_no: 'KHV-000042' };
    case 'payment_due':
      return { ...base, payment: pay };
    case 'payment_reminder':
      return { ...base, payment: { ...pay, status: 'pending' } };
    case 'payment_confirmed':
      return { ...base, payment: { amount_paid: 1250, method: 'cash', received_by: 'Deniz Kaya' } };
    case 'payment_rejected':
      return { ...base, payment: { ...pay, reason: 'Dekonttaki tutar 1.000 TL görünüyor, etkinlik ücreti 1.250 TL.' } };
    case 'payment_waived':
      return { ...base, payment: { note: 'Gönüllü ekibimizde olduğun için teşekkürler!' } };
    case 'registration_cancelled':
      return { ...base, by_admin: true, refund_pending: true, amount_paid: 1250 };
    case 'refund_completed':
      return { ...base, payment: { amount_paid: 1250, note: 'İade, ödemeyi gönderdiğin hesaba yapıldı.' } };
    case 'event_reminder_24h':
      return { ...base, payment_status: 'paid' };
    case 'event_reminder_2h':
      return { ...base, payment_status: 'paid' };
    case 'event_changed':
      return {
        ...base,
        old: { starts_at: '2027-04-17T05:30:00+00:00', ends_at: '2027-04-17T18:00:00+00:00', location: 'Kampüs ana kapı' },
        new: { starts_at: event.starts_at, ends_at: event.ends_at, location: event.location },
      };
    case 'event_cancelled':
      return { ...base, refund_expected: true };
    case 'waitlist_seat_open':
      // WAIT-01: automatic registration from the waitlist (paid event, 24 h to pay).
      return {
        ...base,
        promoted: true,
        hold_until: '2027-04-15T18:00:00+00:00',
        payment: { amount_due: 1250, payment_code: 'KPD-9Q2M', iban: pay.iban },
      };
    case 'ops_alert':
      return {
        alert: 'database_size',
        database_bytes: 430 * 1024 * 1024,
        database_alert_bytes: 400 * 1024 * 1024,
        storage_bytes: 210 * 1024 * 1024,
        storage_alert_bytes: 800 * 1024 * 1024,
        email_full_days: 1,
        email_daily_limit: 70,
      };
  }
}

/** Önizlemede "yarın" görünsün diye sabit bir an */
export const SAMPLE_NOW = new Date('2027-04-16T09:00:00.000Z');

export const SAMPLE_NAME = 'Ayşe Yılmaz';

