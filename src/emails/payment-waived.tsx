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
  const { event } = props;
  return (
    <Layout
      preview={`${event.title} ücretin muaf tutuldu. Giriş QR kodun açıldı.`}
      eyebrow="Ücret muafiyeti"
      tone="mint"
      baseUrl={props.baseUrl}
      preferencesUrl={props.preferencesUrl}
      reason={`Bu e-postayı ${event.title} kaydının ödeme durumu değiştiği için aldın.`}
    >
      <Title>Bu etkinlik senden ücret istemiyor</Title>
      <Greeting name={props.name} />
      <P>
        <strong>{event.title}</strong> ücretin muaf tutuldu. Herhangi bir ödeme yapmana gerek yok; giriş QR kodun açıldı.
      </P>
      {props.note ? <Callout tone="mint" title="Not">{props.note}</Callout> : null}
      <EventDetails event={event} registrationNo={props.registrationNo} tone="mint" />
      <Button href={props.qrUrl}>QR kodumu göster</Button>
      <SignOff />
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
