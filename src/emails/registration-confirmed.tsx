import * as React from 'react';
import { CalendarLinksLine } from './components/calendar-links';
import { Button, Callout, EventDetails, Greeting, Layout, P, SignOff, Title } from './components/ui';
import { PREVIEW_COMMON, PREVIEW_EVENT, type CommonProps, type EmailEvent } from './types';

export type RegistrationConfirmedProps = CommonProps & {
  event: EmailEvent;
  registrationNo: string;
  qrUrl: string;
};

export default function RegistrationConfirmed(props: RegistrationConfirmedProps) {
  const { event, locale } = props;
  const c =
    locale === 'tr'
      ? {
          preview: `Yerin ayrıldı. ${event.title} için QR kodun hazır.`,
          eyebrow: 'Kayıt onayı',
          reason: `Bu e-postayı ${event.title} etkinliğine kayıt olduğun için aldın.`,
          title: 'Yerin ayrıldı, görüşmek üzere!',
          intro: <><strong>{event.title}</strong> kaydın tamamlandı. Seni aramızda görmek için sabırsızlanıyoruz.</>,
          qr: 'Girişte QR kodunu göstermen yeterli. Kodun her zaman Kayıtlarım sayfasında; internetin zayıf olabileceği yerler için önceden bir göz atmanı öneririz.',
          button: 'QR kodumu göster',
          planTitle: 'Planın değişirse',
          plan: 'Katılamayacaksan kaydını Kayıtlarım sayfasından iptal edebilirsin. Böylece yerin bekleyen başka birine geçer.',
        }
      : {
          preview: `Your spot is saved. Your QR code for ${event.title} is ready.`,
          eyebrow: 'Registration confirmed',
          reason: `You received this e-mail because you registered for ${event.title}.`,
          title: 'Your spot is saved, see you there!',
          intro: <>Your registration for <strong>{event.title}</strong> is complete. We can’t wait to see you.</>,
          qr: 'Just show your QR code at the entrance. It is always on the My registrations page; have a look beforehand in case the signal is weak on the day.',
          button: 'Show my QR code',
          planTitle: 'If your plans change',
          plan: "If you can't make it, cancel from the My registrations page so your spot goes to someone who is waiting.",
        };
  return (
    <Layout locale={locale} preview={c.preview} eyebrow={c.eyebrow} tone="mint" baseUrl={props.baseUrl} preferencesUrl={props.preferencesUrl} reason={c.reason}>
      <Title>{c.title}</Title>
      <Greeting name={props.name} locale={locale} />
      <P>{c.intro}</P>
      <EventDetails locale={locale} event={event} registrationNo={props.registrationNo} tone="mint" />
      <P>{c.qr}</P>
      <Button href={props.qrUrl}>{c.button}</Button>
      <CalendarLinksLine locale={locale} event={event} />
      <Callout tone="grape" title={c.planTitle}>{c.plan}</Callout>
      <SignOff locale={locale} />
    </Layout>
  );
}

RegistrationConfirmed.PreviewProps = {
  ...PREVIEW_COMMON,
  event: { ...PREVIEW_EVENT, title: 'Kahve ve Tanışma Buluşması', location: 'Kütüphane bahçesi', endsAt: '2027-04-17T08:30:00.000Z' },
  registrationNo: 'KHV-000042',
  qrUrl: `${PREVIEW_COMMON.baseUrl}/qr`,
} satisfies RegistrationConfirmedProps;
