import * as React from 'react';
import { Button, Callout, Details, EventDetails, Greeting, Layout, P, SignOff, Steps, Subtitle, Title } from './components/ui';
import { formatIban, formatMoney } from '@/lib/email/format';
import { PREVIEW_COMMON, PREVIEW_EVENT, type CommonProps, type EmailEvent } from './types';

export type PaymentDueProps = CommonProps & {
  event: EmailEvent;
  registrationNo: string;
  amountDue: number;
  paymentCode: string;
  iban: string | null;
  registrationsUrl: string;
};

export default function PaymentDue(props: PaymentDueProps) {
  const { event } = props;
  const iban = formatIban(props.iban);
  return (
    <Layout
      preview={`Kaydın alındı. Ödeme kodun: ${props.paymentCode}. Tutar: ${formatMoney(props.amountDue)}.`}
      eyebrow="Kayıt alındı · Ödeme bekleniyor"
      tone="sun"
      baseUrl={props.baseUrl}
      preferencesUrl={props.preferencesUrl}
      reason={`Bu e-postayı ${event.title} etkinliğine kayıt olduğun için aldın.`}
    >
      <Title>Kaydın alındı, son bir adım kaldı</Title>
      <Greeting name={props.name} />
      <P>
        <strong>{event.title}</strong> için kaydını aldık. Ödemen onaylandığı anda yerin kesinleşir ve giriş QR kodun açılır.
      </P>
      <EventDetails event={event} registrationNo={props.registrationNo} />

      <Subtitle>Ödeme bilgileri</Subtitle>
      <Details
        tone="sun"
        rows={[
          { label: 'Tutar', value: formatMoney(props.amountDue), strong: true },
          { label: 'IBAN', value: iban, mono: true },
          { label: 'Açıklama', value: props.paymentCode, mono: true, strong: true },
        ]}
      />
      <Callout tone="sun" title="Açıklamaya yalnızca bu kodu yaz">
        Havale açıklamasına <strong>{props.paymentCode}</strong> yazman, ödemeni senin kaydınla eşleştirmemizin tek yolu. Kod yoksa onay gecikebilir.
      </Callout>

      <Subtitle>Nasıl ödersin?</Subtitle>
      {iban ? (
        <Steps
          items={[
            <>Yukarıdaki IBAN’a {formatMoney(props.amountDue)} gönder, açıklamaya ödeme kodunu yaz.</>,
            <>Dekontu (PDF veya ekran görüntüsü) Kayıtlarım sayfasından yükle.</>,
            <>Ekibimiz kontrol edip onaylayınca sana haber veririz; QR kodun da o an açılır.</>,
          ]}
        />
      ) : (
        <P>Bu etkinlikte ödeme elden alınıyor. Kayıtlarım sayfasından nakit ödeme QR kodunu oluşturup etkinlik görevlisine göstermen yeterli.</P>
      )}
      <Button href={props.registrationsUrl}>{iban ? 'Dekontumu yükle' : 'Kayıtlarıma git'}</Button>
      {iban ? (
        <P muted>
          Elden ödemeyi tercih edersen Kayıtlarım sayfasından nakit ödeme QR kodu oluşturup görevliye gösterebilirsin. Ödeme alındığında sana ayrıca yazarız.
        </P>
      ) : null}
      <SignOff />
    </Layout>
  );
}

PaymentDue.PreviewProps = {
  ...PREVIEW_COMMON,
  event: PREVIEW_EVENT,
  registrationNo: 'KPD-000184',
  amountDue: 1250,
  paymentCode: 'KPD-7F3A',
  iban: 'TR120006400000112345678901',
  registrationsUrl: `${PREVIEW_COMMON.baseUrl}/kayitlarim`,
} satisfies PaymentDueProps;
