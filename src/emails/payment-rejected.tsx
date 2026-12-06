import * as React from 'react';
import { Button, Callout, Details, Greeting, Layout, P, SignOff, Steps, Title } from './components/ui';
import { formatIban, formatMoney } from '@/lib/email/format';
import { PREVIEW_COMMON, PREVIEW_EVENT, type CommonProps, type EmailEvent } from './types';

export type PaymentRejectedProps = CommonProps & {
  event: EmailEvent;
  registrationNo: string;
  reason: string | null;
  amountDue: number;
  paymentCode: string;
  iban: string | null;
  registrationsUrl: string;
};

export default function PaymentRejected(props: PaymentRejectedProps) {
  const { event } = props;
  return (
    <Layout
      preview={`Dekontunu onaylayamadık${props.reason ? `: ${props.reason}` : ''}. Yeni dekont yükleyebilirsin.`}
      eyebrow="Dekont tekrar gerekli"
      tone="blush"
      baseUrl={props.baseUrl}
      preferencesUrl={props.preferencesUrl}
      reason={`Bu e-postayı ${event.title} kaydının ödeme durumu değiştiği için aldın.`}
    >
      <Title>Dekontunu onaylayamadık</Title>
      <Greeting name={props.name} />
      <P>
        <strong>{event.title}</strong> için yüklediğin dekontu inceledik ama onaylayamadık. Kaydın hâlâ duruyor; yeni bir dekont yüklemen yeterli.
      </P>
      {props.reason ? (
        <Callout tone="blush" title="Ekibimizin notu">
          {props.reason}
        </Callout>
      ) : null}
      <Steps
        items={[
          <>Ödemenin doğru IBAN’a ve tam tutarla ({formatMoney(props.amountDue)}) yapıldığını kontrol et.</>,
          <>Açıklamada <strong>{props.paymentCode}</strong> kodu görünüyor olmalı.</>,
          <>Tarih, tutar ve alıcının okunduğu net bir dekontu Kayıtlarım sayfasından yükle.</>,
        ]}
      />
      <Details
        rows={[
          { label: 'Tutar', value: formatMoney(props.amountDue), strong: true },
          { label: 'IBAN', value: formatIban(props.iban), mono: true },
          { label: 'Açıklama', value: props.paymentCode, mono: true, strong: true },
          { label: 'Kayıt no', value: props.registrationNo, mono: true },
        ]}
      />
      <Button href={props.registrationsUrl}>Yeni dekont yükle</Button>
      <P muted>Ödemeyi yaptığından eminsen ve sorun devam ediyorsa bu e-postayı yanıtla; banka hareketlerini birlikte kontrol edelim.</P>
      <SignOff />
    </Layout>
  );
}

PaymentRejected.PreviewProps = {
  ...PREVIEW_COMMON,
  event: PREVIEW_EVENT,
  registrationNo: 'KPD-000184',
  reason: 'Dekonttaki tutar 1.000 TL görünüyor, etkinlik ücreti 1.250 TL.',
  amountDue: 1250,
  paymentCode: 'KPD-7F3A',
  iban: 'TR120006400000112345678901',
  registrationsUrl: `${PREVIEW_COMMON.baseUrl}/kayitlarim`,
} satisfies PaymentRejectedProps;
