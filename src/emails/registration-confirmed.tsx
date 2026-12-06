import * as React from 'react';
import { Button, Callout, EventDetails, Greeting, Layout, P, SignOff, Title } from './components/ui';
import { PREVIEW_COMMON, PREVIEW_EVENT, type CommonProps, type EmailEvent } from './types';

export type RegistrationConfirmedProps = CommonProps & {
  event: EmailEvent;
  registrationNo: string;
  qrUrl: string;
};

export default function RegistrationConfirmed(props: RegistrationConfirmedProps) {
  const { event } = props;
  return (
    <Layout
      preview={`Yerin ayrıldı. ${event.title} için QR kodun hazır.`}
      eyebrow="Kayıt onayı"
      tone="mint"
      baseUrl={props.baseUrl}
      preferencesUrl={props.preferencesUrl}
      reason={`Bu e-postayı ${event.title} etkinliğine kayıt olduğun için aldın.`}
    >
      <Title>Yerin ayrıldı, görüşmek üzere!</Title>
      <Greeting name={props.name} />
      <P>
        <strong>{event.title}</strong> kaydın tamamlandı. Seni aramızda görmek için sabırsızlanıyoruz.
      </P>
      <EventDetails event={event} registrationNo={props.registrationNo} tone="mint" />
      <P>Girişte QR kodunu göstermen yeterli. Kodun her zaman Kayıtlarım sayfasında, internetin zayıf olduğu yerlerde de açılabilmesi için önceden bir göz atmanı öneririz.</P>
      <Button href={props.qrUrl}>QR kodumu göster</Button>
      <Callout tone="grape" title="Planın değişirse">
        Katılamayacaksan kaydını Kayıtlarım sayfasından iptal edebilirsin. Böylece yerin bekleyen başka birine geçer.
      </Callout>
      <SignOff />
    </Layout>
  );
}

RegistrationConfirmed.PreviewProps = {
  ...PREVIEW_COMMON,
  event: { ...PREVIEW_EVENT, title: 'Kahve ve Tanışma Buluşması', location: 'Kütüphane bahçesi', endsAt: '2027-04-17T08:30:00.000Z' },
  registrationNo: 'KHV-000042',
  qrUrl: `${PREVIEW_COMMON.baseUrl}/qr`,
} satisfies RegistrationConfirmedProps;
