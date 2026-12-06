import * as React from 'react';
import { Button, Details, EventDetails, Greeting, Layout, P, SignOff, Title } from './components/ui';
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
  const { event } = props;
  const cash = props.method === 'cash';
  return (
    <Layout
      preview={`${formatMoney(props.amountPaid)} ödemen ${cash ? 'teslim alındı' : 'onaylandı'}. Giriş QR kodun açıldı.`}
      eyebrow={cash ? 'Elden ödeme alındı' : 'Ödeme onaylandı'}
      tone="mint"
      baseUrl={props.baseUrl}
      preferencesUrl={props.preferencesUrl}
      reason={`Bu e-postayı ${event.title} kaydının ödeme durumu değiştiği için aldın. Makbuz yerine saklayabilirsin.`}
    >
      <Title>{cash ? 'Ödemeni teslim aldık' : 'Ödemen onaylandı'}, yerin kesin!</Title>
      <Greeting name={props.name} />
      <P>
        <strong>{event.title}</strong> için ödemen {cash ? 'elden teslim alındı' : 'kontrol edildi ve onaylandı'}. Giriş QR kodun artık açık.
      </P>
      <Details
        tone="mint"
        rows={[
          { label: 'Tutar', value: formatMoney(props.amountPaid), strong: true },
          { label: 'Yöntem', value: cash ? 'Elden (nakit)' : 'Havale / EFT' },
          { label: 'Teslim alan', value: cash ? props.receivedBy : null },
          { label: 'Kayıt no', value: props.registrationNo, mono: true },
        ]}
      />
      <EventDetails event={event} />
      <Button href={props.qrUrl}>QR kodumu göster</Button>
      <P muted>Bir tutarsızlık görürsen bu e-postayı yanıtlaman yeterli, birlikte bakarız.</P>
      <SignOff />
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
