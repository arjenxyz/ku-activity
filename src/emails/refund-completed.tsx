import * as React from 'react';
import { Callout, DETAIL_LABELS, Details, Greeting, Layout, P, SignOff, Title } from './components/ui';
import { formatMoney } from '@/lib/email/format';
import { PREVIEW_COMMON, PREVIEW_EVENT, type CommonProps, type EmailEvent } from './types';

export type RefundCompletedProps = CommonProps & {
  event: EmailEvent;
  registrationNo: string;
  amount: number;
  note: string | null;
};

export default function RefundCompleted(props: RefundCompletedProps) {
  const { event, locale } = props;
  const amount = formatMoney(props.amount, locale);
  const c =
    locale === 'tr'
      ? {
          preview: `${amount} iaden yapıldı.`,
          eyebrow: 'İade tamamlandı',
          reason: `Bu e-postayı ${event.title} ödemenin iadesi tamamlandığı için aldın.`,
          title: 'İaden yapıldı',
          intro: <><strong>{event.title}</strong> için ödediğin tutarın iadesini tamamladık. Bankana bağlı olarak hesabına geçmesi birkaç iş günü sürebilir.</>,
          amountLabel: 'İade tutarı',
          noteTitle: 'Ekibimizin notu',
          outro: 'Birkaç iş günü içinde hesabında göremezsen bu e-postayı yanıtla, birlikte kontrol edelim.',
        }
      : {
          preview: `Your ${amount} refund has been sent.`,
          eyebrow: 'Refund completed',
          reason: `You received this e-mail because the refund for ${event.title} is complete.`,
          title: 'Your refund is on its way',
          intro: <>We’ve completed the refund for <strong>{event.title}</strong>. Depending on your bank, it may take a few business days to reach your account.</>,
          amountLabel: 'Refund amount',
          noteTitle: 'Note from our team',
          outro: "If you don't see it within a few business days, reply to this e-mail and we'll check it together.",
        };
  return (
    <Layout locale={locale} preview={c.preview} eyebrow={c.eyebrow} tone="mint" baseUrl={props.baseUrl} preferencesUrl={props.preferencesUrl} reason={c.reason}>
      <Title>{c.title}</Title>
      <Greeting name={props.name} locale={locale} />
      <P>{c.intro}</P>
      <Details
        tone="mint"
        rows={[
          { label: c.amountLabel, value: amount, strong: true },
          { label: DETAIL_LABELS[locale].event, value: event.title },
          { label: DETAIL_LABELS[locale].registrationNo, value: props.registrationNo, mono: true },
        ]}
      />
      {props.note ? <Callout tone="grape" title={c.noteTitle}>{props.note}</Callout> : null}
      <P muted>{c.outro}</P>
      <SignOff locale={locale} />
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
