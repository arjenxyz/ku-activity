import * as React from 'react';
import { CalendarLinksLine } from './components/calendar-links';
import { Button, DETAIL_LABELS, Details, EventDetails, Greeting, Layout, P, SignOff, Title } from './components/ui';
import { formatMoney } from '@/lib/email/format';
import { PREVIEW_COMMON, PREVIEW_EVENT, type CommonProps, type EmailEvent } from './types';

export type PaymentConfirmedProps = CommonProps & {
  event: EmailEvent;
  registrationNo: string;
  amountPaid: number;
  method: 'transfer' | 'cash' | null;
  /** Elden ödemede parayı teslim alan görevli */
  receivedBy: string | null;
  qrUrl: string;
};

export default function PaymentConfirmed(props: PaymentConfirmedProps) {
  const { event, locale } = props;
  const cash = props.method === 'cash';
  const amount = formatMoney(props.amountPaid, locale);
  const c =
    locale === 'tr'
      ? {
          preview: `${amount} ödemen ${cash ? 'teslim alındı' : 'onaylandı'}. Giriş QR kodun açıldı.`,
          eyebrow: cash ? 'Elden ödeme alındı' : 'Ödeme onaylandı',
          reason: `Bu e-postayı ${event.title} kaydının ödeme durumu değiştiği için aldın. Makbuz yerine saklayabilirsin.`,
          title: `${cash ? 'Ödemeni teslim aldık' : 'Ödemen onaylandı'}, yerin kesin!`,
          intro: <><strong>{event.title}</strong> için ödemen {cash ? 'elden teslim alındı' : 'kontrol edildi ve onaylandı'}. Giriş QR kodun artık açık.</>,
          labels: { amount: 'Tutar', method: 'Yöntem', receivedBy: 'Teslim alan' },
          method: cash ? 'Elden (nakit)' : 'Havale / EFT',
          button: 'QR kodumu göster',
          outro: 'Bir tutarsızlık görürsen bu e-postayı yanıtlaman yeterli, birlikte bakarız.',
        }
      : {
          preview: `Your ${amount} payment has been ${cash ? 'received' : 'approved'}. Your entry QR code is unlocked.`,
          eyebrow: cash ? 'Cash payment received' : 'Payment approved',
          reason: `You received this e-mail because the payment status of your ${event.title} registration changed. You can keep it as a receipt.`,
          title: `${cash ? 'We received your payment' : 'Your payment is approved'}, your spot is confirmed!`,
          intro: <>Your payment for <strong>{event.title}</strong> has been {cash ? 'received in cash' : 'checked and approved'}. Your entry QR code is now unlocked.</>,
          labels: { amount: 'Amount', method: 'Method', receivedBy: 'Received by' },
          method: cash ? 'Cash' : 'Bank transfer',
          button: 'Show my QR code',
          outro: "If anything looks wrong, just reply to this e-mail and we'll look into it together.",
        };
  return (
    <Layout locale={locale} preview={c.preview} eyebrow={c.eyebrow} tone="mint" baseUrl={props.baseUrl} preferencesUrl={props.preferencesUrl} reason={c.reason}>
      <Title>{c.title}</Title>
      <Greeting name={props.name} locale={locale} />
      <P>{c.intro}</P>
      <Details
        tone="mint"
        rows={[
          { label: c.labels.amount, value: amount, strong: true },
          { label: c.labels.method, value: c.method },
          { label: c.labels.receivedBy, value: cash ? props.receivedBy : null },
          { label: DETAIL_LABELS[locale].registrationNo, value: props.registrationNo, mono: true },
        ]}
      />
      <EventDetails locale={locale} event={event} />
      <Button href={props.qrUrl}>{c.button}</Button>
      <CalendarLinksLine locale={locale} event={event} />
      <P muted>{c.outro}</P>
      <SignOff locale={locale} />
    </Layout>
  );
}

PaymentConfirmed.PreviewProps = {
  ...PREVIEW_COMMON,
  event: PREVIEW_EVENT,
  registrationNo: 'KPD-000184',
  amountPaid: 1250,
  method: 'transfer',
  receivedBy: null,
  qrUrl: `${PREVIEW_COMMON.baseUrl}/qr`,
} satisfies PaymentConfirmedProps;
