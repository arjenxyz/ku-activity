import * as React from 'react';
import { Button, Callout, EventDetails, Greeting, Layout, P, SignOff, Title } from './components/ui';
import { formatMoney, formatTime, relativeDay } from '@/lib/email/format';
import { PREVIEW_COMMON, PREVIEW_EVENT, type CommonProps, type EmailEvent } from './types';

export type EventReminderProps = CommonProps & {
  window: '24h' | '2h';
  event: EmailEvent;
  registrationNo: string;
  /** Ödeme bekleniyorsa uyarı gösterilir */
  paymentPending: boolean;
  amountDue: number | null;
  qrUrl: string;
  registrationsUrl: string;
  /** Göreli gün hesabı için (testlerde sabitlenir) */
  now?: Date;
};

export default function EventReminder(props: EventReminderProps) {
  const { event } = props;
  const soon = props.window === '2h';
  const day = relativeDay(event.startsAt, props.now);
  const time = formatTime(event.startsAt);
  return (
    <Layout
      preview={
        soon
          ? `${event.title} birazdan başlıyor: ${time}${event.location ? `, ${event.location}` : ''}.`
          : `${capitalize(day)}, saat ${time}: ${event.title}. QR kodun hazır mı?`
      }
      eyebrow={soon ? 'Birazdan başlıyor' : 'Etkinlik hatırlatması'}
      tone={props.paymentPending ? 'sun' : 'grape'}
      baseUrl={props.baseUrl}
      preferencesUrl={props.preferencesUrl}
      unsubscribeUrl={props.unsubscribeUrl}
      unsubscribeLabel={soon ? '2 saat kala hatırlatmaları kapat' : 'Etkinlik hatırlatmalarını kapat'}
      reason={`Bu hatırlatmayı ${event.title} etkinliğine kayıtlı olduğun için aldın.`}
    >
      <Title>
        {soon ? `Birazdan görüşüyoruz! Saat ${time}` : `${capitalize(day)} görüşüyoruz! Saat ${time}`}
      </Title>
      <Greeting name={props.name} />
      <P>
        {soon ? (
          <>
            <strong>{event.title}</strong> yaklaşık iki saat sonra başlıyor. Yola çıkmadan önce QR kodunu açık tutman girişi hızlandırır.
          </>
        ) : (
          <>
            <strong>{event.title}</strong> için geri sayım başladı. Küçük bir hatırlatma bırakalım dedik.
          </>
        )}
      </P>
      <EventDetails event={event} registrationNo={props.registrationNo} tone={props.paymentPending ? 'sun' : 'grape'} />
      {props.paymentPending ? (
        <>
          <Callout tone="sun" title="Ödemen henüz tamamlanmadı">
            Girişte QR kodunun açılması için ödemenin onaylanmış olması gerekiyor
            {props.amountDue ? ` (${formatMoney(props.amountDue)})` : ''}. Dekontu yüklediysen onay için ekibimiz çalışıyor; yüklemediysen şimdi tamamlayabilirsin.
          </Callout>
          <Button href={props.registrationsUrl}>Ödeme durumuma bak</Button>
        </>
      ) : (
        <Button href={props.qrUrl}>QR kodumu aç</Button>
      )}
      {!soon ? (
        <P muted>Katılamayacaksan kaydını şimdiden iptal etmen, yerin başka birine açılmasını sağlar. Teşekkürler!</P>
      ) : null}
      <SignOff />
    </Layout>
  );
}

function capitalize(value: string) {
  return value ? value.charAt(0).toLocaleUpperCase('tr-TR') + value.slice(1) : value;
}

EventReminder.PreviewProps = {
  ...PREVIEW_COMMON,
  unsubscribeUrl: `${PREVIEW_COMMON.baseUrl}/api/notifications/unsubscribe?t=ornek&c=reminders`,
  window: '24h',
  event: PREVIEW_EVENT,
  registrationNo: 'KPD-000184',
  paymentPending: false,
  amountDue: null,
  qrUrl: `${PREVIEW_COMMON.baseUrl}/qr`,
  registrationsUrl: `${PREVIEW_COMMON.baseUrl}/kayitlarim`,
  now: new Date('2027-04-16T07:00:00.000Z'),
} satisfies EventReminderProps;
