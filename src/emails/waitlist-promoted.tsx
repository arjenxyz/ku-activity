import * as React from "react";
import {
  Button,
  Callout,
  Details,
  EventDetails,
  Greeting,
  Layout,
  P,
  SignOff,
  Subtitle,
  Title,
} from "./components/ui";
import {
  formatDate,
  formatIban,
  formatMoney,
  formatTime,
} from "@/lib/email/format";
import {
  PREVIEW_COMMON,
  PREVIEW_EVENT,
  type CommonProps,
  type EmailEvent,
} from "./types";

/**
 * WAIT-01: the student was first in line and a seat freed up, so the registration was made for
 * them automatically. Sent as kind `waitlist_seat_open` with `payload.promoted = true`; it replaces
 * the registration_confirmed / payment_due mail for that registration (one e-mail, not two).
 */
export type WaitlistPromotedProps = CommonProps & {
  event: EmailEvent;
  registrationNo: string;
  /** Paid events only: pay by this time (ISO) or the seat goes to the next person. */
  payBy: string | null;
  payment: {
    amountDue: number;
    paymentCode: string;
    iban: string | null;
  } | null;
  registrationsUrl: string;
  qrUrl: string;
};

export default function WaitlistPromoted(props: WaitlistPromotedProps) {
  const { event, locale, payment, payBy } = props;
  const paid = payment !== null && payment.amountDue > 0;
  const date = payBy ? formatDate(payBy, locale) : "";
  const time = payBy ? formatTime(payBy, locale) : "";
  const amount = paid ? formatMoney(payment.amountDue, locale) : "";
  const iban = paid ? formatIban(payment.iban) : null;
  const c =
    locale === "tr"
      ? {
          preview: paid
            ? `Sıra sana geldi, kaydın yapıldı. ${payBy ? `Son ödeme: ${date} ${time}.` : ""}`
            : `Sıra sana geldi, ${event.title} kaydın yapıldı.`,
          eyebrow: "Bekleme listesi · Kaydın yapıldı",
          reason: `Bu e-postayı ${event.title} bekleme listesine yazıldığın için aldın.`,
          title: "Sıra sana geldi, kaydın yapıldı!",
          intro: (
            <>
              Bekleme listesinde olduğun <strong>{event.title}</strong>{" "}
              etkinliğinde yer açıldı ve kaydını senin için otomatik yaptık.
            </>
          ),
          payTitle: "Ödeme bilgileri",
          labels: { amount: "Tutar", iban: "IBAN", reference: "Açıklama" },
          deadlineTitle: "Ödemeyi zamanında yap",
          deadline: `Yerini korumak için ödemeni ${date}, saat ${time}'e kadar yap ve dekontu yükle. Ödeme gelmezse yer listedeki bir sonraki kişiye geçer.`,
          freeNote:
            "Etkinlik ücretsiz, başka bir şey yapmana gerek yok. Giriş QR kodun Kayıtlarım sayfasında.",
          button: paid ? "Ödemeyi yap" : "QR kodumu gör",
          outro:
            "Artık katılamıyorsan Kayıtlarım sayfasından kaydını iptal et; yer bir sonraki kişiye geçer.",
        }
      : {
          preview: paid
            ? `You're in: we registered you. ${payBy ? `Pay by ${date} ${time}.` : ""}`
            : `You're in: we registered you for ${event.title}.`,
          eyebrow: "Waiting list · Registered",
          reason: `You received this e-mail because you joined the waiting list for ${event.title}.`,
          title: "It's your turn, you're registered!",
          intro: (
            <>
              A spot opened up for <strong>{event.title}</strong>, which you
              were on the waiting list for, and we registered you automatically.
            </>
          ),
          payTitle: "Payment details",
          labels: { amount: "Amount", iban: "IBAN", reference: "Reference" },
          deadlineTitle: "Pay in time",
          deadline: `To keep your spot, pay by ${date}, ${time} and upload the receipt. If no payment arrives, the spot goes to the next person on the list.`,
          freeNote:
            "The event is free, there's nothing else to do. Your entry QR code is on the My registrations page.",
          button: paid ? "Pay now" : "See my QR code",
          outro:
            "If you can't come any more, cancel on the My registrations page so the next person gets the spot.",
        };
  return (
    <Layout
      locale={locale}
      preview={c.preview}
      eyebrow={c.eyebrow}
      tone="mint"
      baseUrl={props.baseUrl}
      preferencesUrl={props.preferencesUrl}
      reason={c.reason}
    >
      <Title>{c.title}</Title>
      <Greeting name={props.name} locale={locale} />
      <P>{c.intro}</P>
      <EventDetails
        locale={locale}
        event={event}
        registrationNo={props.registrationNo}
        tone="mint"
      />
      {paid ? (
        <>
          <Subtitle>{c.payTitle}</Subtitle>
          <Details
            tone="sun"
            rows={[
              { label: c.labels.amount, value: amount, strong: true },
              { label: c.labels.iban, value: iban, mono: true },
              {
                label: c.labels.reference,
                value: payment.paymentCode,
                mono: true,
                strong: true,
              },
            ]}
          />
          {payBy ? (
            <Callout tone="sun" title={c.deadlineTitle}>
              {c.deadline}
            </Callout>
          ) : null}
        </>
      ) : (
        <P>{c.freeNote}</P>
      )}
      <Button href={paid ? props.registrationsUrl : props.qrUrl}>
        {c.button}
      </Button>
      <P muted>{c.outro}</P>
      <SignOff locale={locale} />
    </Layout>
  );
}

WaitlistPromoted.PreviewProps = {
  ...PREVIEW_COMMON,
  event: PREVIEW_EVENT,
  registrationNo: "KPD-000185",
  payBy: "2027-04-15T18:00:00.000Z",
  payment: {
    amountDue: 1250,
    paymentCode: "KPD-9Q2M",
    iban: "TR120006400000112345678901",
  },
  registrationsUrl: `${PREVIEW_COMMON.baseUrl}/kayitlarim`,
  qrUrl: `${PREVIEW_COMMON.baseUrl}/qr`,
} satisfies WaitlistPromotedProps;
