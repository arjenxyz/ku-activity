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
  const { event, locale, paymentCode } = props;
  const iban = formatIban(props.iban);
  const amount = formatMoney(props.amountDue, locale);
  const c =
    locale === 'tr'
      ? {
          preview: `Kaydın alındı. Ödeme kodun: ${paymentCode}. Tutar: ${amount}.`,
          eyebrow: 'Kayıt alındı · Ödeme bekleniyor',
          reason: `Bu e-postayı ${event.title} etkinliğine kayıt olduğun için aldın.`,
          title: 'Kaydın alındı, son bir adım kaldı',
          intro: <><strong>{event.title}</strong> için kaydını aldık. Ödemen onaylandığı anda yerin kesinleşir ve giriş QR kodun açılır.</>,
          payTitle: 'Ödeme bilgileri',
          labels: { amount: 'Tutar', iban: 'IBAN', reference: 'Açıklama' },
          codeTitle: 'Açıklamaya yalnızca bu kodu yaz',
          code: <>Havale açıklamasına <strong>{paymentCode}</strong> yazman, ödemeni senin kaydınla eşleştirmemizin tek yolu. Kod yoksa onay gecikebilir.</>,
          howTitle: 'Nasıl ödersin?',
          steps: [
            <>Yukarıdaki IBAN’a {amount} gönder, açıklamaya ödeme kodunu yaz.</>,
            <>Dekontu (PDF veya ekran görüntüsü) Kayıtlarım sayfasından yükle.</>,
            <>Ekibimiz kontrol edip onaylayınca sana haber veririz; QR kodun da o an açılır.</>,
          ],
          cashOnly: 'Bu etkinlikte ödeme elden alınıyor. Kayıtlarım sayfasından nakit ödeme QR kodunu oluşturup etkinlik görevlisine göstermen yeterli.',
          button: iban ? 'Dekontumu yükle' : 'Kayıtlarıma git',
          cash: 'Elden ödemeyi tercih edersen Kayıtlarım sayfasından nakit ödeme QR kodu oluşturup görevliye gösterebilirsin. Ödeme alındığında sana ayrıca yazarız.',
        }
      : {
          preview: `We got your registration. Payment code: ${paymentCode}. Amount: ${amount}.`,
          eyebrow: 'Registered · Payment pending',
          reason: `You received this e-mail because you registered for ${event.title}.`,
          title: "You're registered, one step to go",
          intro: <>We have your registration for <strong>{event.title}</strong>. As soon as your payment is approved, your spot is confirmed and your entry QR code unlocks.</>,
          payTitle: 'Payment details',
          labels: { amount: 'Amount', iban: 'IBAN', reference: 'Reference' },
          codeTitle: 'Use only this code as the reference',
          code: <>Writing <strong>{paymentCode}</strong> in the transfer description is how we match your payment to your registration. Without it, approval may take longer.</>,
          howTitle: 'How to pay',
          steps: [
            <>Send {amount} to the IBAN above with your payment code as the reference.</>,
            <>Upload the receipt (PDF or screenshot) on the My registrations page.</>,
            <>Once our team has checked it, we’ll let you know and your QR code unlocks right away.</>,
          ],
          cashOnly: 'Payment for this event is taken in cash. Create a cash payment QR code on the My registrations page and show it to a staff member.',
          button: iban ? 'Upload my receipt' : 'Go to my registrations',
          cash: "Prefer to pay in cash? Create a cash payment QR code on the My registrations page and show it to a staff member. We'll e-mail you once it's received.",
        };
  return (
    <Layout locale={locale} preview={c.preview} eyebrow={c.eyebrow} tone="sun" baseUrl={props.baseUrl} preferencesUrl={props.preferencesUrl} reason={c.reason}>
      <Title>{c.title}</Title>
      <Greeting name={props.name} locale={locale} />
      <P>{c.intro}</P>
      <EventDetails locale={locale} event={event} registrationNo={props.registrationNo} />

      <Subtitle>{c.payTitle}</Subtitle>
      <Details
        tone="sun"
        rows={[
          { label: c.labels.amount, value: amount, strong: true },
          { label: c.labels.iban, value: iban, mono: true },
          { label: c.labels.reference, value: paymentCode, mono: true, strong: true },
        ]}
      />
      <Callout tone="sun" title={c.codeTitle}>{c.code}</Callout>

      <Subtitle>{c.howTitle}</Subtitle>
      {iban ? <Steps items={c.steps} /> : <P>{c.cashOnly}</P>}
      <Button href={props.registrationsUrl}>{c.button}</Button>
      {iban ? <P muted>{c.cash}</P> : null}
      <SignOff locale={locale} />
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
