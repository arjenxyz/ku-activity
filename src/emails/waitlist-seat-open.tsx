import * as React from 'react';
import { Button, Callout, EventDetails, Greeting, Layout, P, SignOff, Title } from './components/ui';
import { formatDate, formatTime } from '@/lib/email/format';
import { PREVIEW_COMMON, PREVIEW_EVENT, type CommonProps, type EmailEvent } from './types';

export type WaitlistSeatOpenProps = CommonProps & {
  event: EmailEvent;
  /** Yerin ne zamana kadar tutulduğu (ISO); yoksa "ilk gelen alır" */
  holdUntil: string | null;
  claimUrl: string;
};

export default function WaitlistSeatOpen(props: WaitlistSeatOpenProps) {
  const { event } = props;
  return (
    <Layout
      preview={`${event.title} için bir yer açıldı. ${props.holdUntil ? `Son onay: saat ${formatTime(props.holdUntil)}.` : 'İlk onaylayan alır.'}`}
      eyebrow="Bekleme listesi"
      tone="mint"
      baseUrl={props.baseUrl}
      preferencesUrl={props.preferencesUrl}
      reason={`Bu e-postayı ${event.title} bekleme listesine yazıldığın için aldın.`}
    >
      <Title>Müjde, senin için bir yer açıldı!</Title>
      <Greeting name={props.name} />
      <P>
        Bekleme listesinde olduğun <strong>{event.title}</strong> etkinliğinde bir kişilik yer boşaldı.
      </P>
      <EventDetails event={event} tone="mint" />
      {props.holdUntil ? (
        <Callout tone="sun" title="Yerin kısa süre tutuluyor">
          Bu yeri senin için ayırdık. Son onay zamanı: {formatDate(props.holdUntil)}, saat {formatTime(props.holdUntil)}. O zamana kadar onaylamazsan yer listedeki bir sonraki kişiye geçer.
        </Callout>
      ) : (
        <Callout tone="sun" title="Hızlı olmak gerek">
          Yer, listedeki herkese aynı anda duyuruldu; ilk onaylayan alır.
        </Callout>
      )}
      <Button href={props.claimUrl}>Yerimi al</Button>
      <P muted>Artık katılamıyorsan hiçbir şey yapmana gerek yok; yer bir sonraki kişiye geçecek.</P>
      <SignOff />
    </Layout>
  );
}

WaitlistSeatOpen.PreviewProps = {
  ...PREVIEW_COMMON,
  event: PREVIEW_EVENT,
  holdUntil: '2027-04-15T18:00:00.000Z',
  claimUrl: `${PREVIEW_COMMON.baseUrl}/etkinlikler/kapadokya-gezisi`,
} satisfies WaitlistSeatOpenProps;
