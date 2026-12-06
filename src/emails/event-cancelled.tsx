import * as React from 'react';
import { Button, Callout, EventDetails, Greeting, Layout, P, SignOff, Title } from './components/ui';
import { PREVIEW_COMMON, PREVIEW_EVENT, type CommonProps, type EmailEvent } from './types';

export type EventCancelledProps = CommonProps & {
  event: EmailEvent;
  registrationNo: string;
  refundExpected: boolean;
  eventsUrl: string;
};

export default function EventCancelled(props: EventCancelledProps) {
  const { event } = props;
  return (
    <Layout
      preview={`Üzgünüz, ${event.title} iptal edildi.${props.refundExpected ? ' Ödemen iade edilecek.' : ''}`}
      eyebrow="Etkinlik iptal edildi"
      tone="blush"
      baseUrl={props.baseUrl}
      preferencesUrl={props.preferencesUrl}
      reason={`Bu e-postayı ${event.title} etkinliğine kayıtlı olduğun için aldın.`}
    >
      <Title>Üzgünüz, bu buluşma iptal oldu</Title>
      <Greeting name={props.name} />
      <P>
        <strong>{event.title}</strong> etkinliğini iptal etmek zorunda kaldık. Planlarını bozduğumuz için gerçekten üzgünüz. Kaydın ve QR kodun artık geçersiz.
      </P>
      <EventDetails event={event} registrationNo={props.registrationNo} tone="blush" />
      {props.refundExpected ? (
        <Callout tone="grape" title="Ödemen iade edilecek">
          Yaptığın ödemenin tamamını iade edeceğiz. İade tamamlandığında sana ayrıca haber vereceğiz; gerekirse ekibimiz iade bilgileri için seninle iletişime geçecek.
        </Callout>
      ) : null}
      <P>Yakında yeni etkinliklerle görüşmek dileğiyle. Takvimde seni bekleyen başka buluşmalar da var:</P>
      <Button href={props.eventsUrl} variant="soft">Yaklaşan etkinlikler</Button>
      <SignOff />
    </Layout>
  );
}

EventCancelled.PreviewProps = {
  ...PREVIEW_COMMON,
  event: PREVIEW_EVENT,
  registrationNo: 'KPD-000184',
  refundExpected: true,
  eventsUrl: `${PREVIEW_COMMON.baseUrl}/etkinlikler`,
} satisfies EventCancelledProps;
