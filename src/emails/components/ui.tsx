import * as React from 'react';
import {
  Body,
  Button as EmailButton,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Img,
  Link,
  Preview,
  Section,
  Text,
} from 'react-email';
import { APP_DISCLAIMER, APP_DISCLAIMER_EN, APP_NAME } from '@/lib/brand';
import { formatRange, type EmailLocale } from '@/lib/email/format';

/**
 * Buluşuruz e-posta tasarımı: sitedeki yumuşak, sıcak görünümün e-posta karşılığı.
 * Renkler tailwind.config.ts ile aynı (ink, grape, sun, mint, blush). E-posta
 * istemcileri CSS değişkeni ve çoğu medya sorgusunu desteklemediği için stiller satır içi.
 */
export const colors = {
  ink: '#221C46',
  inkSoft: '#4A4470',
  inkMuted: '#6B6690', // #7A7598 beyaz üstünde 4.5:1'in altında kalıyor; biraz koyulaştırıldı
  grape50: '#F5F2FF',
  grape100: '#EFEBFF',
  grape200: '#DCD4FF',
  grape600: '#6E56F8',
  grape700: '#5A41E0',
  sun100: '#FFF3D1',
  sun500: '#F5B12A',
  mint100: '#DDF8EE',
  mint600: '#16A57A',
  blush100: '#FFE8EF',
  blush400: '#FF8FB1',
  page: '#F7F5FC',
  white: '#FFFFFF',
} as const;

const fontStack = "'Lexend', 'Plus Jakarta Sans', 'Segoe UI', Helvetica, Arial, sans-serif";
const displayStack = "'Plus Jakarta Sans', 'Lexend', 'Segoe UI', Helvetica, Arial, sans-serif";

export type Tone = 'grape' | 'sun' | 'mint' | 'blush';

// accent: metin için (beyaz/açık zemin üstünde 4.5:1 kontrast), bar: kartın üstündeki renk şeridi
const toneStyles: Record<Tone, { bg: string; border: string; accent: string; bar: string }> = {
  grape: { bg: colors.grape50, border: colors.grape200, accent: colors.grape700, bar: colors.grape600 },
  sun: { bg: colors.sun100, border: '#F8DFA0', accent: '#8A5A00', bar: colors.sun500 },
  mint: { bg: colors.mint100, border: '#B7EBD8', accent: '#0E7A5A', bar: colors.mint600 },
  blush: { bg: colors.blush100, border: '#FFC9D9', accent: '#A3244C', bar: colors.blush400 },
};

export type LayoutProps = {
  locale: EmailLocale;
  preview: string;
  /** Tepedeki küçük etiket, ör. "Kayıt onayı" */
  eyebrow: string;
  tone?: Tone;
  baseUrl: string;
  /** Neden bu e-postayı aldığını anlatan cümle (alt bilgide) */
  reason: string;
  /** Tercih sayfası bağlantısı; yoksa gösterilmez */
  preferencesUrl?: string | null;
  /** Hatırlatma gibi kapatılabilen e-postalarda "kapat" bağlantısı */
  unsubscribeUrl?: string | null;
  unsubscribeLabel?: string;
  children: React.ReactNode;
};

export function Layout({
  locale,
  preview,
  eyebrow,
  tone = 'grape',
  baseUrl,
  reason,
  preferencesUrl,
  unsubscribeUrl,
  unsubscribeLabel,
  children,
}: LayoutProps) {
  const t = toneStyles[tone];
  const logo = baseUrl.startsWith('https://') ? `${baseUrl}/brand/app-icon.png` : null;
  return (
    <Html lang={locale} dir="ltr">
      <Head>
        <meta name="color-scheme" content="light" />
        <meta name="supported-color-schemes" content="light" />
      </Head>
      <Body lang={locale} style={{ backgroundColor: colors.page, margin: 0, padding: '24px 0', fontFamily: fontStack, color: colors.ink }}>
        <Preview>{preview}</Preview>
        <Container style={{ maxWidth: '560px', width: '100%', margin: '0 auto', padding: '0 12px' }}>
          <Section style={{ padding: '8px 8px 16px' }}>
            <Link href={baseUrl} style={{ textDecoration: 'none', color: colors.ink }}>
              {logo ? (
                <Img
                  src={logo}
                  width="32"
                  height="32"
                  alt={locale === 'tr' ? `${APP_NAME} ana sayfası` : `${APP_NAME} home page`}
                  style={{ display: 'inline-block', borderRadius: '10px', verticalAlign: 'middle' }}
                />
              ) : null}
              <span
                style={{
                  fontFamily: displayStack,
                  fontWeight: 800,
                  fontSize: '20px',
                  letterSpacing: '-0.02em',
                  verticalAlign: 'middle',
                  marginLeft: logo ? '10px' : 0,
                }}
              >
                {APP_NAME}
                <span style={{ color: colors.sun500 }}>.</span>
              </span>
            </Link>
          </Section>

          <Section
            style={{
              backgroundColor: colors.white,
              borderRadius: '24px',
              border: `1px solid ${colors.grape100}`,
              overflow: 'hidden',
            }}
          >
            <Section style={{ height: '6px', backgroundColor: t.bar, lineHeight: '6px', fontSize: '1px' }}>
              &nbsp;
            </Section>
            <Section style={{ padding: '28px 28px 8px' }}>
              <Text
                style={{
                  display: 'inline-block',
                  margin: 0,
                  padding: '4px 12px',
                  borderRadius: '999px',
                  backgroundColor: t.bg,
                  border: `1px solid ${t.border}`,
                  color: t.accent,
                  fontSize: '12px',
                  fontWeight: 700,
                  letterSpacing: '0.02em',
                  lineHeight: '18px',
                }}
              >
                {eyebrow}
              </Text>
            </Section>
            <Section style={{ padding: '4px 28px 28px' }}>{children}</Section>
          </Section>

          <Section style={{ padding: '20px 16px 8px' }}>
            <Text style={footerText}>{reason}</Text>
            {unsubscribeUrl || preferencesUrl ? (
              <Text style={footerText}>
                {unsubscribeUrl ? (
                  <>
                    <Link href={unsubscribeUrl} style={footerLink}>
                      {unsubscribeLabel ?? (locale === 'tr' ? 'Bu tür e-postaları kapat' : 'Turn off these e-mails')}
                    </Link>
                    {preferencesUrl ? ' · ' : null}
                  </>
                ) : null}
                {preferencesUrl ? (
                  <Link href={preferencesUrl} style={footerLink}>
                    {locale === 'tr' ? 'E-posta tercihlerim' : 'Email preferences'}
                  </Link>
                ) : null}
              </Text>
            ) : null}
            <Text style={{ ...footerText, color: '#8C88A8' }}>{locale === 'tr' ? APP_DISCLAIMER : APP_DISCLAIMER_EN}</Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

const footerText: React.CSSProperties = {
  margin: '0 0 8px',
  fontSize: '12px',
  lineHeight: '18px',
  color: colors.inkMuted,
  textAlign: 'center',
};
const footerLink: React.CSSProperties = { color: colors.inkSoft, textDecoration: 'underline' };

export function Title({ children }: { children: React.ReactNode }) {
  return (
    <Heading
      as="h1"
      style={{
        fontFamily: displayStack,
        fontSize: '26px',
        lineHeight: '32px',
        fontWeight: 800,
        letterSpacing: '-0.02em',
        color: colors.ink,
        margin: '12px 0 12px',
      }}
    >
      {children}
    </Heading>
  );
}

export function Subtitle({ children }: { children: React.ReactNode }) {
  return (
    <Heading
      as="h2"
      style={{ fontSize: '16px', lineHeight: '24px', fontWeight: 700, color: colors.ink, margin: '24px 0 8px' }}
    >
      {children}
    </Heading>
  );
}

export function P({ children, muted = false }: { children: React.ReactNode; muted?: boolean }) {
  return (
    <Text style={{ fontSize: '15px', lineHeight: '24px', color: muted ? colors.inkSoft : colors.ink, margin: '0 0 14px' }}>
      {children}
    </Text>
  );
}

export function Greeting({ name, locale }: { name: string | null; locale: EmailLocale }) {
  if (locale === 'en') return <P>{name ? `Hi ${name},` : 'Hi there,'}</P>;
  return <P>{name ? `Merhaba ${name},` : 'Merhaba,'}</P>;
}

export function Button({ href, children, variant = 'primary' }: { href: string; children: React.ReactNode; variant?: 'primary' | 'soft' }) {
  const primary = variant === 'primary';
  return (
    <Section style={{ margin: '8px 0 18px' }}>
      <EmailButton
        href={href}
        style={{
          backgroundColor: primary ? colors.grape600 : colors.grape50,
          color: primary ? colors.white : colors.grape700,
          border: primary ? 'none' : `1px solid ${colors.grape200}`,
          borderRadius: '999px',
          padding: '13px 24px',
          fontSize: '15px',
          fontWeight: 700,
          textDecoration: 'none',
          display: 'inline-block',
          boxSizing: 'border-box',
        }}
      >
        {children}
      </EmailButton>
    </Section>
  );
}

export type DetailRow = { label: string; value: React.ReactNode; strong?: boolean; mono?: boolean };

/** Etiket / değer kutusu (etkinlik bilgileri, ödeme bilgileri) */
export function Details({ rows, tone = 'grape' }: { rows: DetailRow[]; tone?: Tone }) {
  const t = toneStyles[tone];
  const visible = rows.filter((row) => row.value !== null && row.value !== undefined && row.value !== '');
  return (
    <Section
      style={{
        backgroundColor: t.bg,
        border: `1px solid ${t.border}`,
        borderRadius: '18px',
        padding: '6px 18px',
        margin: '6px 0 18px',
      }}
    >
      <table role="presentation" width="100%" cellPadding={0} cellSpacing={0} style={{ borderCollapse: 'collapse' }}>
        <tbody>
          {visible.map((row, index) => (
            <tr key={row.label}>
              <td
                style={{
                  padding: '10px 12px 10px 0',
                  fontSize: '13px',
                  lineHeight: '20px',
                  color: colors.inkSoft,
                  verticalAlign: 'top',
                  width: '38%',
                  borderTop: index === 0 ? 'none' : `1px solid ${t.border}`,
                }}
              >
                {row.label}
              </td>
              <td
                style={{
                  padding: '10px 0',
                  fontSize: row.mono ? '15px' : '14px',
                  lineHeight: '20px',
                  color: colors.ink,
                  fontWeight: row.strong ? 700 : 500,
                  fontFamily: row.mono ? "'SFMono-Regular', Menlo, Consolas, monospace" : undefined,
                  letterSpacing: row.mono ? '0.04em' : undefined,
                  verticalAlign: 'top',
                  borderTop: index === 0 ? 'none' : `1px solid ${t.border}`,
                }}
              >
                {row.value}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  );
}

/** Renkli bilgi kutusu */
export function Callout({ tone = 'sun', title, children }: { tone?: Tone; title?: string; children: React.ReactNode }) {
  const t = toneStyles[tone];
  return (
    <Section
      style={{
        backgroundColor: t.bg,
        borderRadius: '16px',
        borderLeft: `4px solid ${t.accent}`,
        padding: '14px 18px',
        margin: '4px 0 18px',
      }}
    >
      {title ? (
        <Text style={{ margin: '0 0 4px', fontSize: '14px', lineHeight: '20px', fontWeight: 700, color: t.accent }}>{title}</Text>
      ) : null}
      <Text style={{ margin: 0, fontSize: '14px', lineHeight: '22px', color: colors.ink }}>{children}</Text>
    </Section>
  );
}

/** Numaralı adımlar */
export function Steps({ items }: { items: React.ReactNode[] }) {
  return (
    <table role="presentation" width="100%" cellPadding={0} cellSpacing={0} style={{ margin: '4px 0 18px' }}>
      <tbody>
        {items.map((item, index) => (
          <tr key={index}>
            <td style={{ width: '34px', verticalAlign: 'top', padding: '4px 0' }}>
              <span
                style={{
                  display: 'inline-block',
                  width: '24px',
                  height: '24px',
                  borderRadius: '999px',
                  backgroundColor: colors.grape100,
                  color: colors.grape700,
                  fontSize: '13px',
                  lineHeight: '24px',
                  fontWeight: 700,
                  textAlign: 'center',
                }}
              >
                {index + 1}
              </span>
            </td>
            <td style={{ verticalAlign: 'top', padding: '5px 0', fontSize: '14px', lineHeight: '22px', color: colors.ink }}>{item}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Divider() {
  return <Hr style={{ border: 'none', borderTop: `1px solid ${colors.grape100}`, margin: '20px 0' }} />;
}

export function SignOff({ locale }: { locale: EmailLocale }) {
  return (
    <P muted>
      {locale === 'tr' ? 'Görüşmek üzere,' : 'See you soon,'}
      <br />
      {locale === 'tr' ? `${APP_NAME} ekibi` : `The ${APP_NAME} team`}
    </P>
  );
}

export type EmailEvent = {
  title: string;
  startsAt: string;
  endsAt?: string | null;
  location?: string | null;
  url: string;
};

/** Etkinliğin temel bilgileri */
export const DETAIL_LABELS = {
  tr: { event: 'Etkinlik', when: 'Ne zaman', where: 'Nerede', registrationNo: 'Kayıt no' },
  en: { event: 'Event', when: 'When', where: 'Where', registrationNo: 'Registration no.' },
} as const;

export function EventDetails({
  locale,
  event,
  registrationNo,
  tone = 'grape',
  extra = [],
}: {
  locale: EmailLocale;
  event: EmailEvent;
  registrationNo?: string | null;
  tone?: Tone;
  extra?: DetailRow[];
}) {
  return (
    <Details
      tone={tone}
      rows={[
        { label: DETAIL_LABELS[locale].event, value: event.title, strong: true },
        { label: DETAIL_LABELS[locale].when, value: formatRange(event.startsAt, event.endsAt, locale) },
        { label: DETAIL_LABELS[locale].where, value: event.location || null },
        { label: DETAIL_LABELS[locale].registrationNo, value: registrationNo || null, mono: true },
        ...extra,
      ]}
    />
  );
}

export function SmallLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} style={{ color: colors.grape700, textDecoration: 'underline', fontWeight: 600 }}>
      {children}
    </Link>
  );
}
