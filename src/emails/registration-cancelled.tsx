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
  const { event, locale } = props;
  const amount = formatMoney(props.amountPaid, locale);
  const c =
    locale === 'tr'
      ? {
          preview: `${event.title} kaydın iptal edildi.${props.refundPending ? ' İaden başlatıldı.' : ''}`,
          eyebrow: 'Kayıt iptali',
          reason: `Bu e-postayı ${event.title} kaydında bir değişiklik olduğu için aldın.`,
          title: 'Kaydın iptal edildi',
          intro: props.byAdmin
            ? <><strong>{event.title}</strong> kaydın etkinlik ekibi tarafından iptal edildi. Giriş QR kodun artık geçerli değil.</>
            : <><strong>{event.title}</strong> kaydını iptal ettin. Giriş QR kodun artık geçerli değil.</>,
          refundTitle: 'İaden başlatıldı',
          refund: `Ödediğin ${amount} iade edilecek. İade yapıldığında sana ayrıca e-posta göndereceğiz. İade için ekibimiz seninle iletişime geçebilir.`,
          outro: props.byAdmin
            ? 'Bunun bir hata olduğunu düşünüyorsan bu e-postayı yanıtlaman yeterli, hemen bakarız.'
            : 'Fikrin değişirse, kontenjan oldukça yeniden kayıt olabilirsin.',
          button: 'Diğer etkinliklere göz at',
        }
      : {
          preview: `Your registration for ${event.title} has been cancelled.${props.refundPending ? ' Your refund has started.' : ''}`,
          eyebrow: 'Registration cancelled',
          reason: `You received this e-mail because your registration for ${event.title} changed.`,
          title: 'Your registration was cancelled',
          intro: props.byAdmin
            ? <>Your registration for <strong>{event.title}</strong> was cancelled by the event team. Your entry QR code is no longer valid.</>
            : <>You cancelled your registration for <strong>{event.title}</strong>. Your entry QR code is no longer valid.</>,
          refundTitle: 'Your refund has started',
          refund: `The ${amount} you paid will be refunded. We'll e-mail you again once it's done. Our team may contact you for the refund details.`,
          outro: props.byAdmin
            ? "If you think this is a mistake, just reply to this e-mail and we'll look into it right away."
            : 'If you change your mind, you can register again while spots are available.',
          button: 'Browse other events',
        };
  return (
    <Layout locale={locale} preview={c.preview} eyebrow={c.eyebrow} tone="blush" baseUrl={props.baseUrl} preferencesUrl={props.preferencesUrl} reason={c.reason}>
      <Title>{c.title}</Title>
      <Greeting name={props.name} locale={locale} />
      <P>{c.intro}</P>
      <EventDetails locale={locale} event={event} registrationNo={props.registrationNo} tone="blush" />
      {props.refundPending ? <Callout tone="grape" title={c.refundTitle}>{c.refund}</Callout> : null}
      <P muted>{c.outro}</P>
      <Button href={props.eventsUrl} variant="soft">{c.button}</Button>
      <SignOff locale={locale} />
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
