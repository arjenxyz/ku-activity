import * as React from 'react';
import { Button, Callout, EventDetails, Greeting, Layout, P, SignOff, Title } from './components/ui';
import { PREVIEW_COMMON, PREVIEW_EVENT, type CommonProps, type EmailEvent } from './types';

export type PaymentWaivedProps = CommonProps & {
  event: EmailEvent;
  registrationNo: string;
  note: string | null;
  qrUrl: string;
};

export default function PaymentWaived(props: PaymentWaivedProps) {
  const { event, locale } = props;
  const c =
    locale === 'tr'
      ? {
          preview: `${event.title} ücretin muaf tutuldu. Giriş QR kodun açıldı.`,
          eyebrow: 'Ücret muafiyeti',
          reason: `Bu e-postayı ${event.title} kaydının ödeme durumu değiştiği için aldın.`,
          title: 'Bu etkinlik senden ücret istemiyor',
          intro: <><strong>{event.title}</strong> ücretin muaf tutuldu. Herhangi bir ödeme yapmana gerek yok; giriş QR kodun açıldı.</>,
          noteTitle: 'Not',
          button: 'QR kodumu göster',
        }
      : {
          preview: `Your fee for ${event.title} has been waived. Your entry QR code is unlocked.`,
          eyebrow: 'Fee waived',
          reason: `You received this e-mail because the payment status of your ${event.title} registration changed.`,
          title: "This one's on us",
          intro: <>Your fee for <strong>{event.title}</strong> has been waived. You don’t need to pay anything, and your entry QR code is unlocked.</>,
          noteTitle: 'Note',
          button: 'Show my QR code',
        };
  return (
    <Layout locale={locale} preview={c.preview} eyebrow={c.eyebrow} tone="mint" baseUrl={props.baseUrl} preferencesUrl={props.preferencesUrl} reason={c.reason}>
      <Title>{c.title}</Title>
      <Greeting name={props.name} locale={locale} />
      <P>{c.intro}</P>
      {props.note ? <Callout tone="mint" title={c.noteTitle}>{props.note}</Callout> : null}
      <EventDetails locale={locale} event={event} registrationNo={props.registrationNo} tone="mint" />
      <Button href={props.qrUrl}>{c.button}</Button>
      <SignOff locale={locale} />
    </Layout>
  );
}

PaymentWaived.PreviewProps = {
  ...PREVIEW_COMMON,
  event: PREVIEW_EVENT,
  registrationNo: 'KPD-000190',
  note: 'Gönüllü ekibimizde olduğun için teşekkürler!',
  qrUrl: `${PREVIEW_COMMON.baseUrl}/qr`,
} satisfies PaymentWaivedProps;
