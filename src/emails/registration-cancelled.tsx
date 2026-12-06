import * as React from 'react';
import { Button, Callout, EventDetails, Greeting, Layout, P, SignOff, Title } from './components/ui';
import { formatMoney } from '@/lib/email/format';
import { PREVIEW_COMMON, PREVIEW_EVENT, type CommonProps, type EmailEvent } from './types';

export type RegistrationCancelledProps = CommonProps & {
  event: EmailEvent;
  registrationNo: string;
  byAdmin: boolean;
  refundPending: boolean;
  amountPaid: number;
  eventsUrl: string;
};

export default function RegistrationCancelled(props: RegistrationCancelledProps) {
  const { event } = props;
  return (
    <Layout
      preview={`${event.title} kaydın iptal edildi.${props.refundPending ? ' İaden başlatıldı.' : ''}`}
      eyebrow="Kayıt iptali"
      tone="blush"
      baseUrl={props.baseUrl}
      preferencesUrl={props.preferencesUrl}
      reason={`Bu e-postayı ${event.title} kaydında bir değişiklik olduğu için aldın.`}
    >
      <Title>Kaydın iptal edildi</Title>
      <Greeting name={props.name} />
      <P>
        {props.byAdmin ? (
          <>
            <strong>{event.title}</strong> kaydın etkinlik ekibi tarafından iptal edildi. Giriş QR kodun artık geçerli değil.
          </>
        ) : (
          <>
            <strong>{event.title}</strong> kaydını iptal ettin. Giriş QR kodun artık geçerli değil.
          </>
        )}
      </P>
      <EventDetails event={event} registrationNo={props.registrationNo} tone="blush" />
      {props.refundPending ? (
        <Callout tone="grape" title="İaden başlatıldı">
          Ödediğin {formatMoney(props.amountPaid)} iade edilecek. İade yapıldığında sana ayrıca e-posta göndereceğiz. İade için ekibimiz seninle iletişime geçebilir.
        </Callout>
      ) : null}
      <P muted>
        {props.byAdmin
          ? 'Bunun bir hata olduğunu düşünüyorsan bu e-postayı yanıtlaman yeterli, hemen bakarız.'
          : 'Fikrin değişirse, kontenjan oldukça yeniden kayıt olabilirsin.'}
      </P>
      <Button href={props.eventsUrl} variant="soft">Diğer etkinliklere göz at</Button>
      <SignOff />
    </Layout>
  );
}

RegistrationCancelled.PreviewProps = {
  ...PREVIEW_COMMON,
  event: PREVIEW_EVENT,
  registrationNo: 'KPD-000184',
  byAdmin: true,
  refundPending: true,
  amountPaid: 1250,
  eventsUrl: `${PREVIEW_COMMON.baseUrl}/etkinlikler`,
} satisfies RegistrationCancelledProps;
