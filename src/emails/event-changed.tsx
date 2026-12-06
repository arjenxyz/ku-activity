import * as React from 'react';
import { Button, DETAIL_LABELS, Details, Greeting, Layout, P, SignOff, Title } from './components/ui';
import { formatRange, type EmailLocale } from '@/lib/email/format';
import { PREVIEW_COMMON, PREVIEW_EVENT, type CommonProps, type EmailEvent } from './types';

export type EventSnapshot = { startsAt: string; endsAt: string | null; location: string | null };

export type EventChangedProps = CommonProps & {
  event: EmailEvent;
  registrationNo: string;
  before: EventSnapshot;
  after: EventSnapshot;
};

export function changedParts(before: EventSnapshot, after: EventSnapshot) {
  const time =
    new Date(before.startsAt).getTime() !== new Date(after.startsAt).getTime() ||
    (before.endsAt ? new Date(before.endsAt).getTime() : null) !== (after.endsAt ? new Date(after.endsAt).getTime() : null);
  const place = (before.location ?? '') !== (after.location ?? '');
  return { time, place };
}

const SUMMARY: Record<EmailLocale, { both: string; time: string; place: string; other: string }> = {
  tr: { both: 'saat ve yer değişti', time: 'saat değişti', place: 'yer değişti', other: 'bilgiler güncellendi' },
  en: { both: 'new time and place', time: 'new time', place: 'new place', other: 'details updated' },
};

export function changeSummary(before: EventSnapshot, after: EventSnapshot, locale: EmailLocale = 'tr') {
  const { time, place } = changedParts(before, after);
  const s = SUMMARY[locale];
  if (time && place) return s.both;
  if (time) return s.time;
  if (place) return s.place;
  return s.other;
}

export default function EventChanged(props: EventChangedProps) {
  const { event, before, after, locale } = props;
  const { time, place } = changedParts(before, after);
  const summary = changeSummary(before, after, locale);
  const struck: React.CSSProperties = { textDecoration: 'line-through', color: '#6B6690' };
  const c =
    locale === 'tr'
      ? {
          preview: `${event.title}: ${summary}. Yeni bilgiler içeride.`,
          eyebrow: 'Etkinlik güncellemesi',
          unsubscribe: 'Değişiklik bildirimlerini kapat',
          reason: `Bu e-postayı ${event.title} etkinliğine kayıtlı olduğun için aldın.`,
          title: 'Planda küçük bir değişiklik var',
          intro: <><strong>{event.title}</strong> etkinliğinde {summary}. Kaydın ve QR kodun aynen geçerli, senin bir şey yapmana gerek yok.</>,
          labels: { newTime: 'Yeni zaman', oldTime: 'Eski zaman', time: 'Zaman', newPlace: 'Yeni yer', oldPlace: 'Eski yer', place: 'Yer', tbd: 'Duyurulacak' },
          outro: 'Yeni zaman sana uymuyorsa kaydını Kayıtlarım sayfasından iptal edebilirsin; ödeme yaptıysan iade için bu e-postayı yanıtlaman yeterli.',
          button: 'Etkinlik sayfasına git',
        }
      : {
          preview: `${event.title}: ${summary}. The updated details are inside.`,
          eyebrow: 'Event update',
          unsubscribe: 'Turn off change notifications',
          reason: `You received this e-mail because you're registered for ${event.title}.`,
          title: "There's a small change of plan",
          intro: <><strong>{event.title}</strong> has {time && place ? 'a new time and place' : time ? 'a new time' : place ? 'a new place' : 'updated details'}. Your registration and QR code are still valid; you don’t need to do anything.</>,
          labels: { newTime: 'New time', oldTime: 'Old time', time: 'Time', newPlace: 'New place', oldPlace: 'Old place', place: 'Place', tbd: 'To be announced' },
          outro: "If the new time doesn't work for you, cancel from the My registrations page; if you've paid, just reply to this e-mail for a refund.",
          button: 'Go to the event page',
        };
  const l = c.labels;
  return (
    <Layout
      locale={locale}
      preview={c.preview}
      eyebrow={c.eyebrow}
      tone="sun"
      baseUrl={props.baseUrl}
      preferencesUrl={props.preferencesUrl}
      unsubscribeUrl={props.unsubscribeUrl}
      unsubscribeLabel={c.unsubscribe}
      reason={c.reason}
    >
      <Title>{c.title}</Title>
      <Greeting name={props.name} locale={locale} />
      <P>{c.intro}</P>
      <Details
        tone="sun"
        rows={[
          ...(time
            ? [
                { label: l.newTime, value: formatRange(after.startsAt, after.endsAt, locale), strong: true },
                { label: l.oldTime, value: <span style={struck}>{formatRange(before.startsAt, before.endsAt, locale)}</span> },
              ]
            : [{ label: l.time, value: formatRange(after.startsAt, after.endsAt, locale) }]),
          ...(place
            ? [
                { label: l.newPlace, value: after.location || l.tbd, strong: true },
                { label: l.oldPlace, value: before.location ? <span style={struck}>{before.location}</span> : null },
              ]
            : [{ label: l.place, value: after.location }]),
          { label: DETAIL_LABELS[locale].registrationNo, value: props.registrationNo, mono: true },
        ]}
      />
      <P muted>{c.outro}</P>
      <Button href={event.url}>{c.button}</Button>
      <SignOff locale={locale} />
    </Layout>
  );
}

EventChanged.PreviewProps = {
  ...PREVIEW_COMMON,
  unsubscribeUrl: `${PREVIEW_COMMON.baseUrl}/api/notifications/unsubscribe?t=ornek&c=event_updates`,
  event: PREVIEW_EVENT,
  registrationNo: 'KPD-000184',
  before: { startsAt: '2027-04-17T05:30:00.000Z', endsAt: '2027-04-17T18:00:00.000Z', location: 'Kampüs ana kapı' },
  after: { startsAt: PREVIEW_EVENT.startsAt, endsAt: PREVIEW_EVENT.endsAt ?? null, location: PREVIEW_EVENT.location ?? null },
} satisfies EventChangedProps;
