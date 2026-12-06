import * as React from 'react';
import { Button, Details, Greeting, Layout, P, SignOff, Title } from './components/ui';
import { formatRange } from '@/lib/email/format';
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

export function changeSummary(before: EventSnapshot, after: EventSnapshot) {
  const { time, place } = changedParts(before, after);
  if (time && place) return 'saat ve yer değişti';
  if (time) return 'saat değişti';
  if (place) return 'yer değişti';
  return 'bilgiler güncellendi';
}

export default function EventChanged(props: EventChangedProps) {
  const { event, before, after } = props;
  const { time, place } = changedParts(before, after);
  const summary = changeSummary(before, after);
  const struck: React.CSSProperties = { textDecoration: 'line-through', color: '#6B6690' };
  return (
    <Layout
      preview={`${event.title}: ${summary}. Yeni bilgiler içeride.`}
      eyebrow="Etkinlik güncellemesi"
      tone="sun"
      baseUrl={props.baseUrl}
      preferencesUrl={props.preferencesUrl}
      unsubscribeUrl={props.unsubscribeUrl}
      unsubscribeLabel="Değişiklik bildirimlerini kapat"
      reason={`Bu e-postayı ${event.title} etkinliğine kayıtlı olduğun için aldın.`}
    >
      <Title>Planda küçük bir değişiklik var</Title>
      <Greeting name={props.name} />
      <P>
        <strong>{event.title}</strong> etkinliğinde {summary}. Kaydın ve QR kodun aynen geçerli, senin bir şey yapmana gerek yok.
      </P>
      <Details
        tone="sun"
        rows={[
          ...(time
            ? [
                { label: 'Yeni zaman', value: formatRange(after.startsAt, after.endsAt), strong: true },
                { label: 'Eski zaman', value: <span style={struck}>{formatRange(before.startsAt, before.endsAt)}</span> },
              ]
            : [{ label: 'Zaman', value: formatRange(after.startsAt, after.endsAt) }]),
          ...(place
            ? [
                { label: 'Yeni yer', value: after.location || 'Duyurulacak', strong: true },
                { label: 'Eski yer', value: before.location ? <span style={struck}>{before.location}</span> : null },
              ]
            : [{ label: 'Yer', value: after.location }]),
          { label: 'Kayıt no', value: props.registrationNo, mono: true },
        ]}
      />
      <P muted>Yeni zaman sana uymuyorsa kaydını Kayıtlarım sayfasından iptal edebilirsin; ödeme yaptıysan iade için bu e-postayı yanıtlaman yeterli.</P>
      <Button href={event.url}>Etkinlik sayfasına git</Button>
      <SignOff />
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
