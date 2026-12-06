import * as React from 'react';
import { Callout, Details, Greeting, Layout, P, SignOff, Title } from './components/ui';
import { formatMoney } from '@/lib/email/format';
import { PREVIEW_COMMON, PREVIEW_EVENT, type CommonProps, type EmailEvent } from './types';

export type RefundCompletedProps = CommonProps & {
  event: EmailEvent;
  registrationNo: string;
  amount: number;
  note: string | null;
};

export default function RefundCompleted(props: RefundCompletedProps) {
  const { event } = props;
  return (
    <Layout
      preview={`${formatMoney(props.amount)} iaden yapıldı.`}
      eyebrow="İade tamamlandı"
      tone="mint"
      baseUrl={props.baseUrl}
      preferencesUrl={props.preferencesUrl}
      reason={`Bu e-postayı ${event.title} ödemenin iadesi tamamlandığı için aldın.`}
    >
      <Title>İaden yapıldı</Title>
      <Greeting name={props.name} />
      <P>
        <strong>{event.title}</strong> için ödediğin tutarın iadesini tamamladık. Bankana bağlı olarak hesabına geçmesi birkaç iş günü sürebilir.
      </P>
      <Details
        tone="mint"
        rows={[
          { label: 'İade tutarı', value: formatMoney(props.amount), strong: true },
          { label: 'Etkinlik', value: event.title },
          { label: 'Kayıt no', value: props.registrationNo, mono: true },
        ]}
      />
      {props.note ? <Callout tone="grape" title="Ekibimizin notu">{props.note}</Callout> : null}
      <P muted>Birkaç iş günü içinde hesabında göremezsen bu e-postayı yanıtla, birlikte kontrol edelim.</P>
      <SignOff />
    </Layout>
  );
}

RefundCompleted.PreviewProps = {
  ...PREVIEW_COMMON,
  event: PREVIEW_EVENT,
  registrationNo: 'KPD-000184',
  amount: 1250,
  note: 'İade, ödemeyi gönderdiğin hesaba yapıldı.',
} satisfies RefundCompletedProps;
