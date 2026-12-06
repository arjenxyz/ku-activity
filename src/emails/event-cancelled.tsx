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
  const { event, locale } = props;
  const c =
    locale === 'tr'
      ? {
          preview: `Üzgünüz, ${event.title} iptal edildi.${props.refundExpected ? ' Ödemen iade edilecek.' : ''}`,
          eyebrow: 'Etkinlik iptal edildi',
          reason: `Bu e-postayı ${event.title} etkinliğine kayıtlı olduğun için aldın.`,
          title: 'Üzgünüz, bu buluşma iptal oldu',
          intro: <><strong>{event.title}</strong> etkinliğini iptal etmek zorunda kaldık. Planlarını bozduğumuz için gerçekten üzgünüz. Kaydın ve QR kodun artık geçersiz.</>,
          refundTitle: 'Ödemen iade edilecek',
          refund: 'Yaptığın ödemenin tamamını iade edeceğiz. İade tamamlandığında sana ayrıca haber vereceğiz; gerekirse ekibimiz iade bilgileri için seninle iletişime geçecek.',
          outro: 'Yakında yeni etkinliklerle görüşmek dileğiyle. Takvimde seni bekleyen başka buluşmalar da var:',
          button: 'Yaklaşan etkinlikler',
        }
      : {
          preview: `Sorry, ${event.title} has been cancelled.${props.refundExpected ? ' Your payment will be refunded.' : ''}`,
          eyebrow: 'Event cancelled',
          reason: `You received this e-mail because you were registered for ${event.title}.`,
          title: "We're sorry, this one is cancelled",
          intro: <>We had to cancel <strong>{event.title}</strong>. We’re really sorry for disrupting your plans. Your registration and QR code are no longer valid.</>,
          refundTitle: 'Your payment will be refunded',
          refund: "We'll refund your payment in full and let you know once it's done; if needed, our team will contact you for the refund details.",
          outro: 'We hope to see you at another event soon. There are more meetups waiting on the calendar:',
          button: 'Upcoming events',
        };
  return (
    <Layout locale={locale} preview={c.preview} eyebrow={c.eyebrow} tone="blush" baseUrl={props.baseUrl} preferencesUrl={props.preferencesUrl} reason={c.reason}>
      <Title>{c.title}</Title>
      <Greeting name={props.name} locale={locale} />
      <P>{c.intro}</P>
      <EventDetails locale={locale} event={event} registrationNo={props.registrationNo} tone="blush" />
      {props.refundExpected ? <Callout tone="grape" title={c.refundTitle}>{c.refund}</Callout> : null}
      <P>{c.outro}</P>
      <Button href={props.eventsUrl} variant="soft">{c.button}</Button>
      <SignOff locale={locale} />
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
