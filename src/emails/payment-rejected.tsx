import * as React from 'react';
import { Button, Callout, DETAIL_LABELS, Details, Greeting, Layout, P, SignOff, Steps, Title } from './components/ui';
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
  const { event, locale, paymentCode } = props;
  const amount = formatMoney(props.amountDue, locale);
  const c =
    locale === 'tr'
      ? {
          preview: `Dekontunu onaylayamadık${props.reason ? `: ${props.reason}` : ''}. Yeni dekont yükleyebilirsin.`,
          eyebrow: 'Dekont tekrar gerekli',
          reason: `Bu e-postayı ${event.title} kaydının ödeme durumu değiştiği için aldın.`,
          title: 'Dekontunu onaylayamadık',
          intro: <><strong>{event.title}</strong> için yüklediğin dekontu inceledik ama onaylayamadık. Kaydın hâlâ duruyor; yeni bir dekont yüklemen yeterli.</>,
          noteTitle: 'Ekibimizin notu',
          steps: [
            <>Ödemenin doğru IBAN’a ve tam tutarla ({amount}) yapıldığını kontrol et.</>,
            <>Açıklamada <strong>{paymentCode}</strong> kodu görünüyor olmalı.</>,
            <>Tarih, tutar ve alıcının okunduğu net bir dekontu Kayıtlarım sayfasından yükle.</>,
          ],
          labels: { amount: 'Tutar', iban: 'IBAN', reference: 'Açıklama' },
          button: 'Yeni dekont yükle',
          outro: 'Ödemeyi yaptığından eminsen ve sorun devam ediyorsa bu e-postayı yanıtla; banka hareketlerini birlikte kontrol edelim.',
        }
      : {
          preview: `We couldn't approve your receipt${props.reason ? `: ${props.reason}` : ''}. You can upload a new one.`,
          eyebrow: 'New receipt needed',
          reason: `You received this e-mail because the payment status of your ${event.title} registration changed.`,
          title: "We couldn't approve your receipt",
          intro: <>We checked the receipt you uploaded for <strong>{event.title}</strong> but couldn’t approve it. Your registration is still there; just upload a new receipt.</>,
          noteTitle: 'Note from our team',
          steps: [
            <>Check that the payment went to the right IBAN for the full amount ({amount}).</>,
            <>The code <strong>{paymentCode}</strong> should be visible in the reference.</>,
            <>Upload a clear receipt showing the date, amount and recipient on the My registrations page.</>,
          ],
          labels: { amount: 'Amount', iban: 'IBAN', reference: 'Reference' },
          button: 'Upload a new receipt',
          outro: "If you're sure you paid and the problem continues, reply to this e-mail and we'll check the bank records together.",
        };
  return (
    <Layout locale={locale} preview={c.preview} eyebrow={c.eyebrow} tone="blush" baseUrl={props.baseUrl} preferencesUrl={props.preferencesUrl} reason={c.reason}>
      <Title>{c.title}</Title>
      <Greeting name={props.name} locale={locale} />
      <P>{c.intro}</P>
      {props.reason ? <Callout tone="blush" title={c.noteTitle}>{props.reason}</Callout> : null}
      <Steps items={c.steps} />
      <Details
        rows={[
          { label: c.labels.amount, value: amount, strong: true },
          { label: c.labels.iban, value: formatIban(props.iban), mono: true },
          { label: c.labels.reference, value: paymentCode, mono: true, strong: true },
          { label: DETAIL_LABELS[locale].registrationNo, value: props.registrationNo, mono: true },
        ]}
      />
      <Button href={props.registrationsUrl}>{c.button}</Button>
      <P muted>{c.outro}</P>
      <SignOff locale={locale} />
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
