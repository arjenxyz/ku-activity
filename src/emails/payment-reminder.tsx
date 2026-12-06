import * as React from 'react';
import { Button, DETAIL_LABELS, Details, Greeting, Layout, P, SignOff, Title } from './components/ui';
import { formatDate, formatIban, formatMoney } from '@/lib/email/format';
import { PREVIEW_COMMON, PREVIEW_EVENT, type CommonProps, type EmailEvent } from './types';

export type PaymentReminderProps = CommonProps & {
  event: EmailEvent;
  registrationNo: string;
  amountDue: number;
  paymentCode: string;
  iban: string | null;
  /** Önceki dekont reddedildiyse true */
  previouslyRejected: boolean;
  registrationsUrl: string;
};

export default function PaymentReminder(props: PaymentReminderProps) {
  const { event, locale } = props;
  const date = formatDate(event.startsAt, locale);
  const c =
    locale === 'tr'
      ? {
          preview: `${event.title} ödemen henüz görünmüyor. Kod: ${props.paymentCode}`,
          eyebrow: 'Ödeme hatırlatması',
          unsubscribe: 'Hatırlatmaları kapat',
          reason: 'Bu, kayıt başına yalnızca bir kez gönderdiğimiz hatırlatmadır.',
          title: 'Ödemen henüz bize ulaşmadı',
          intro: (
            <>
              <strong>{event.title}</strong> ({date}) kaydın duruyor, ama ödemesini henüz göremiyoruz.
              {props.previouslyRejected ? ' Önceki dekontun onaylanamamıştı; yeni bir dekont yüklemen yeterli.' : ''} Ödeme tamamlanmadan giriş QR kodun açılmıyor.
            </>
          ),
          labels: { amount: 'Tutar', iban: 'IBAN', reference: 'Açıklama' },
          button: 'Ödememi tamamla',
          outro: 'Zaten ödediysen ve dekontu yüklediysen bu e-postayı görmezden gelebilirsin; ekibimiz incelemeyi tamamlayınca haber vereceğiz. Katılamayacaksan kaydını iptal etmen yerin başkasına açılmasını sağlar.',
        }
      : {
          preview: `We can't see your payment for ${event.title} yet. Code: ${props.paymentCode}`,
          eyebrow: 'Payment reminder',
          unsubscribe: 'Turn off reminders',
          reason: 'This is the only payment reminder we send for a registration.',
          title: "We haven't received your payment yet",
          intro: (
            <>
              Your registration for <strong>{event.title}</strong> ({date}) is still there, but we can’t see the payment yet.
              {props.previouslyRejected ? " Your previous receipt couldn't be approved; just upload a new one." : ''} Your entry QR code unlocks once the payment is complete.
            </>
          ),
          labels: { amount: 'Amount', iban: 'IBAN', reference: 'Reference' },
          button: 'Complete my payment',
          outro: "If you've already paid and uploaded the receipt, you can ignore this e-mail; we'll let you know once our team has checked it. If you can't make it, cancelling frees your spot for someone else.",
        };
  return (
    <Layout
      locale={locale}
      preview={c.preview}
      eyebrow={c.eyebrow}
      tone="sun"
      baseUrl={props.baseUrl}
      preferencesUrl={props.preferencesUrl}
      unsubscribeUrl={props.unsubscribeUrl}
      unsubscribeLabel={c.unsubscribe}
      reason={c.reason}
    >
      <Title>{c.title}</Title>
      <Greeting name={props.name} locale={locale} />
      <P>{c.intro}</P>
      <Details
        tone="sun"
        rows={[
          { label: c.labels.amount, value: formatMoney(props.amountDue, locale), strong: true },
          { label: c.labels.iban, value: formatIban(props.iban), mono: true },
          { label: c.labels.reference, value: props.paymentCode, mono: true, strong: true },
          { label: DETAIL_LABELS[locale].registrationNo, value: props.registrationNo, mono: true },
        ]}
      />
      <Button href={props.registrationsUrl}>{c.button}</Button>
      <P muted>{c.outro}</P>
      <SignOff locale={locale} />
    </Layout>
  );
}

PaymentReminder.PreviewProps = {
  ...PREVIEW_COMMON,
  unsubscribeUrl: `${PREVIEW_COMMON.baseUrl}/api/notifications/unsubscribe?t=ornek&c=reminders`,
  event: PREVIEW_EVENT,
  registrationNo: 'KPD-000184',
  amountDue: 1250,
  paymentCode: 'KPD-7F3A',
  iban: 'TR120006400000112345678901',
  previouslyRejected: false,
  registrationsUrl: `${PREVIEW_COMMON.baseUrl}/kayitlarim`,
} satisfies PaymentReminderProps;
