import * as React from 'react';
import { Button, Callout, EventDetails, Greeting, Layout, P, SignOff, Title } from './components/ui';
import { formatMoney, formatTime, relativeDay } from '@/lib/email/format';
import { PREVIEW_COMMON, PREVIEW_EVENT, type CommonProps, type EmailEvent } from './types';

export type EventReminderProps = CommonProps & {
  window: '24h' | '2h';
  event: EmailEvent;
  registrationNo: string;
  /** Ödeme bekleniyorsa uyarı gösterilir */
  paymentPending: boolean;
  amountDue: number | null;
  qrUrl: string;
  registrationsUrl: string;
  /** Göreli gün hesabı için (testlerde sabitlenir) */
  now?: Date;
};

export function capitalize(value: string, locale: 'tr' | 'en' = 'tr') {
  return value ? value.charAt(0).toLocaleUpperCase(locale === 'tr' ? 'tr-TR' : 'en-GB') + value.slice(1) : value;
}

export default function EventReminder(props: EventReminderProps) {
  const { event, locale } = props;
  const soon = props.window === '2h';
  const day = relativeDay(event.startsAt, props.now, locale);
  const time = formatTime(event.startsAt, locale);
  const amount = props.amountDue ? formatMoney(props.amountDue, locale) : null;
  const where = event.location ? `, ${event.location}` : '';
  const c =
    locale === 'tr'
      ? {
          preview: soon ? `${event.title} birazdan başlıyor: ${time}${where}.` : `${capitalize(day)}, saat ${time}: ${event.title}. QR kodun hazır mı?`,
          eyebrow: soon ? 'Birazdan başlıyor' : 'Etkinlik hatırlatması',
          unsubscribe: soon ? '2 saat kala hatırlatmaları kapat' : 'Etkinlik hatırlatmalarını kapat',
          reason: `Bu hatırlatmayı ${event.title} etkinliğine kayıtlı olduğun için aldın.`,
          title: soon ? `Birazdan görüşüyoruz! Saat ${time}` : `${capitalize(day)} görüşüyoruz! Saat ${time}`,
          intro: soon
            ? <><strong>{event.title}</strong> yaklaşık iki saat sonra başlıyor. Yola çıkmadan önce QR kodunu açık tutman girişi hızlandırır.</>
            : <><strong>{event.title}</strong> için geri sayım başladı. Küçük bir hatırlatma bırakalım dedik.</>,
          payTitle: 'Ödemen henüz tamamlanmadı',
          pay: `Girişte QR kodunun açılması için ödemenin onaylanmış olması gerekiyor${amount ? ` (${amount})` : ''}. Dekontu yüklediysen onay için ekibimiz çalışıyor; yüklemediysen şimdi tamamlayabilirsin.`,
          payButton: 'Ödeme durumuma bak',
          qrButton: 'QR kodumu aç',
          outro: 'Katılamayacaksan kaydını şimdiden iptal etmen, yerin başka birine açılmasını sağlar. Teşekkürler!',
        }
      : {
          preview: soon ? `${event.title} starts soon: ${time}${where}.` : `${capitalize(day, 'en')} at ${time}: ${event.title}. Is your QR code ready?`,
          eyebrow: soon ? 'Starting soon' : 'Event reminder',
          unsubscribe: soon ? 'Turn off 2-hour reminders' : 'Turn off event reminders',
          reason: `You received this reminder because you're registered for ${event.title}.`,
          title: soon ? `See you very soon! It starts at ${time}` : `See you ${day}! It starts at ${time}`,
          intro: soon
            ? <><strong>{event.title}</strong> starts in about two hours. Having your QR code open before you head out makes entry quicker.</>
            : <>The countdown for <strong>{event.title}</strong> has started, so here’s a quick reminder.</>,
          payTitle: 'Your payment is not complete yet',
          pay: `Your QR code only works at the entrance once your payment is approved${amount ? ` (${amount})` : ''}. If you've uploaded a receipt, our team is on it; if not, you can finish it now.`,
          payButton: 'Check my payment',
          qrButton: 'Open my QR code',
          outro: "If you can't make it, cancelling now frees your spot for someone else. Thank you!",
        };
  const tone = props.paymentPending ? 'sun' : 'grape';
  return (
    <Layout
      locale={locale}
      preview={c.preview}
      eyebrow={c.eyebrow}
      tone={tone}
      baseUrl={props.baseUrl}
      preferencesUrl={props.preferencesUrl}
      unsubscribeUrl={props.unsubscribeUrl}
      unsubscribeLabel={c.unsubscribe}
      reason={c.reason}
    >
      <Title>{c.title}</Title>
      <Greeting name={props.name} locale={locale} />
      <P>{c.intro}</P>
      <EventDetails locale={locale} event={event} registrationNo={props.registrationNo} tone={tone} />
      {props.paymentPending ? (
        <>
          <Callout tone="sun" title={c.payTitle}>{c.pay}</Callout>
          <Button href={props.registrationsUrl}>{c.payButton}</Button>
        </>
      ) : (
        <Button href={props.qrUrl}>{c.qrButton}</Button>
      )}
      {!soon ? <P muted>{c.outro}</P> : null}
      <SignOff locale={locale} />
    </Layout>
  );
}

EventReminder.PreviewProps = {
  ...PREVIEW_COMMON,
  unsubscribeUrl: `${PREVIEW_COMMON.baseUrl}/api/notifications/unsubscribe?t=ornek&c=reminders`,
  window: '24h',
  event: PREVIEW_EVENT,
  registrationNo: 'KPD-000184',
  paymentPending: false,
  amountDue: null,
  qrUrl: `${PREVIEW_COMMON.baseUrl}/qr`,
  registrationsUrl: `${PREVIEW_COMMON.baseUrl}/kayitlarim`,
  now: new Date('2027-04-16T07:00:00.000Z'),
} satisfies EventReminderProps;
