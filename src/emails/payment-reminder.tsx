import * as React from 'react';
import { Button, Details, Greeting, Layout, P, SignOff, Title } from './components/ui';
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
  const { event } = props;
  return (
    <Layout
      preview={`${event.title} ödemen henüz görünmüyor. Kod: ${props.paymentCode}`}
      eyebrow="Ödeme hatırlatması"
      tone="sun"
      baseUrl={props.baseUrl}
      preferencesUrl={props.preferencesUrl}
      unsubscribeUrl={props.unsubscribeUrl}
      unsubscribeLabel="Hatırlatmaları kapat"
      reason="Bu, kayıt başına yalnızca bir kez gönderdiğimiz hatırlatmadır."
    >
      <Title>Ödemen henüz bize ulaşmadı</Title>
      <Greeting name={props.name} />
      <P>
        <strong>{event.title}</strong> ({formatDate(event.startsAt)}) kaydın duruyor, ama ödemesini henüz göremiyoruz.
        {props.previouslyRejected ? ' Önceki dekontun onaylanamamıştı; yeni bir dekont yüklemen yeterli.' : ''} Ödeme tamamlanmadan giriş QR kodun açılmıyor.
      </P>
      <Details
        tone="sun"
        rows={[
          { label: 'Tutar', value: formatMoney(props.amountDue), strong: true },
          { label: 'IBAN', value: formatIban(props.iban), mono: true },
          { label: 'Açıklama', value: props.paymentCode, mono: true, strong: true },
          { label: 'Kayıt no', value: props.registrationNo, mono: true },
        ]}
      />
      <Button href={props.registrationsUrl}>Ödememi tamamla</Button>
      <P muted>
        Zaten ödediysen ve dekontu yüklediysen bu e-postayı görmezden gelebilirsin; ekibimiz incelemeyi tamamlayınca haber vereceğiz. Katılamayacaksan kaydını iptal etmen yerin başkasına açılmasını sağlar.
      </P>
      <SignOff />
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
