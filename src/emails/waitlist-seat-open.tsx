import * as React from 'react';
import { Button, Callout, EventDetails, Greeting, Layout, P, SignOff, Title } from './components/ui';
import { formatDate, formatTime } from '@/lib/email/format';
import { PREVIEW_COMMON, PREVIEW_EVENT, type CommonProps, type EmailEvent } from './types';

export type WaitlistSeatOpenProps = CommonProps & {
  event: EmailEvent;
  /** Yerin ne zamana kadar tutulduğu (ISO); yoksa "ilk onaylayan alır" */
  holdUntil: string | null;
  claimUrl: string;
};

export default function WaitlistSeatOpen(props: WaitlistSeatOpenProps) {
  const { event, locale, holdUntil } = props;
  const date = holdUntil ? formatDate(holdUntil, locale) : '';
  const time = holdUntil ? formatTime(holdUntil, locale) : '';
  const c =
    locale === 'tr'
      ? {
          preview: `${event.title} için bir yer açıldı. ${holdUntil ? `Son onay: saat ${time}.` : 'İlk onaylayan alır.'}`,
          eyebrow: 'Bekleme listesi',
          reason: `Bu e-postayı ${event.title} bekleme listesine yazıldığın için aldın.`,
          title: 'Müjde, senin için bir yer açıldı!',
          intro: <>Bekleme listesinde olduğun <strong>{event.title}</strong> etkinliğinde bir kişilik yer boşaldı.</>,
          holdTitle: 'Yerin kısa süre tutuluyor',
          hold: `Bu yeri senin için ayırdık. Son onay zamanı: ${date}, saat ${time}. O zamana kadar onaylamazsan yer listedeki bir sonraki kişiye geçer.`,
          raceTitle: 'Hızlı olmak gerek',
          race: 'Yer, listedeki herkese aynı anda duyuruldu; ilk onaylayan alır.',
          button: 'Yerimi al',
          outro: 'Artık katılamıyorsan hiçbir şey yapmana gerek yok; yer bir sonraki kişiye geçecek.',
        }
      : {
          preview: `A spot just opened up for ${event.title}. ${holdUntil ? `Confirm by ${time}.` : 'First to confirm gets it.'}`,
          eyebrow: 'Waiting list',
          reason: `You received this e-mail because you joined the waiting list for ${event.title}.`,
          title: 'Good news, a spot opened up for you!',
          intro: <>A spot just opened up for <strong>{event.title}</strong>, which you’re on the waiting list for.</>,
          holdTitle: "We're holding it for a short time",
          hold: `We've set this spot aside for you. Please confirm by ${date}, ${time}. After that, it goes to the next person on the list.`,
          raceTitle: 'Be quick',
          race: 'Everyone on the list was told at the same time; the first to confirm gets the spot.',
          button: 'Claim my spot',
          outro: "If you can no longer come, you don't need to do anything; the spot will go to the next person.",
        };
  return (
    <Layout locale={locale} preview={c.preview} eyebrow={c.eyebrow} tone="mint" baseUrl={props.baseUrl} preferencesUrl={props.preferencesUrl} reason={c.reason}>
      <Title>{c.title}</Title>
      <Greeting name={props.name} locale={locale} />
      <P>{c.intro}</P>
      <EventDetails locale={locale} event={event} tone="mint" />
      {holdUntil ? <Callout tone="sun" title={c.holdTitle}>{c.hold}</Callout> : <Callout tone="sun" title={c.raceTitle}>{c.race}</Callout>}
      <Button href={props.claimUrl}>{c.button}</Button>
      <P muted>{c.outro}</P>
      <SignOff locale={locale} />
    </Layout>
  );
}

WaitlistSeatOpen.PreviewProps = {
  ...PREVIEW_COMMON,
  event: PREVIEW_EVENT,
  holdUntil: '2027-04-15T18:00:00.000Z',
  claimUrl: `${PREVIEW_COMMON.baseUrl}/etkinlikler/kapadokya-gezisi`,
} satisfies WaitlistSeatOpenProps;
