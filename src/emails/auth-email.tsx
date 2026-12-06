import * as React from 'react';
import { Button, Callout, Greeting, Layout, P, SignOff, Title } from './components/ui';
import { APP_NAME } from '@/lib/brand';
import type { EmailLocale } from '@/lib/email/format';
import { PREVIEW_COMMON } from './types';

/**
 * Supabase Auth e-postaları (kayıt doğrulama, şifre sıfırlama, sihirli bağlantı, e-posta değişikliği).
 * Bunlar Supabase tarafından gönderilir; `npm run email:export` iki dili Go şablon koşuluyla tek
 * dosyada birleştirip supabase/templates/ altına yazar (kullanıcı metadata'sında `locale: "en"` ise İngilizce).
 */
export type AuthEmailKind = 'confirm_signup' | 'reset_password' | 'magic_link' | 'email_change';

export type AuthEmailProps = {
  locale: EmailLocale;
  kind: AuthEmailKind;
  /** Supabase için `{{ .ConfirmationURL }}` */
  actionUrl: string;
  /** e-posta değişikliğinde yeni adres, Supabase için `{{ .NewEmail }}` */
  newEmail?: string;
  baseUrl: string;
};

type Copy = { subject: string; eyebrow: string; title: string; body: string; button: string; preview: string; note: string };

export const AUTH_COPY: Record<EmailLocale, Record<AuthEmailKind, Copy>> = {
  tr: {
    confirm_signup: {
      subject: `${APP_NAME} hesabını doğrula`,
      eyebrow: 'Hesap doğrulama',
      title: `${APP_NAME}’a hoş geldin!`,
      body: 'Hesabını açtın, şimdi tek bir adım kaldı: bu e-posta adresinin sana ait olduğunu doğrula. Sonra etkinliklere iki dokunuşla kayıt olabilirsin.',
      button: 'E-postamı doğrula',
      preview: 'Hesabını doğrula ve etkinliklere katılmaya başla.',
      note: 'Bu hesabı sen açmadıysan bu e-postayı görmezden gelebilirsin; doğrulanmayan hesap kullanılamaz.',
    },
    reset_password: {
      subject: `${APP_NAME} şifreni sıfırla`,
      eyebrow: 'Şifre sıfırlama',
      title: 'Şifreni mi unuttun? Olur böyle şeyler.',
      body: 'Hesabın için bir şifre sıfırlama isteği aldık. Aşağıdaki düğmeyle yeni şifreni belirleyebilirsin.',
      button: 'Yeni şifre belirle',
      preview: 'Şifreni sıfırlamak için bağlantın burada.',
      note: 'Bu isteği sen yapmadıysan şifren değişmedi; bu e-postayı silebilirsin. Sık tekrar ederse bize haber ver.',
    },
    magic_link: {
      subject: `${APP_NAME} giriş bağlantın`,
      eyebrow: 'Giriş bağlantısı',
      title: 'Giriş bağlantın hazır',
      body: 'Şifre yazmadan giriş yapmak için aşağıdaki düğmeye dokunman yeterli.',
      button: 'Giriş yap',
      preview: 'Tek dokunuşla giriş bağlantın.',
      note: 'Bu bağlantıyı sen istemediysen e-postayı görmezden gel; kimse hesabına girmedi.',
    },
    email_change: {
      subject: 'Yeni e-posta adresini doğrula',
      eyebrow: 'E-posta değişikliği',
      title: 'Yeni e-posta adresini doğrula',
      body: 'Hesabındaki e-posta adresini değiştirmek istedin. Değişikliği tamamlamak için aşağıdaki düğmeye dokun.',
      button: 'Yeni adresimi doğrula',
      preview: 'E-posta adresi değişikliğini onayla.',
      note: 'Bu değişikliği sen istemediysen düğmeye dokunma ve bize hemen yaz.',
    },
  },
  en: {
    confirm_signup: {
      subject: `Confirm your ${APP_NAME} account`,
      eyebrow: 'Confirm your account',
      title: `Welcome to ${APP_NAME}!`,
      body: "Your account is ready, just one step left: confirm that this e-mail address is yours. Then you can sign up for events in a couple of taps.",
      button: 'Confirm my e-mail',
      preview: 'Confirm your account and start joining events.',
      note: "If you didn't create this account, you can ignore this e-mail; an unconfirmed account can't be used.",
    },
    reset_password: {
      subject: `Reset your ${APP_NAME} password`,
      eyebrow: 'Password reset',
      title: 'Forgot your password? It happens.',
      body: 'We received a request to reset the password for your account. Use the button below to choose a new one.',
      button: 'Choose a new password',
      preview: 'Here is your link to reset your password.',
      note: "If you didn't ask for this, your password hasn't changed and you can delete this e-mail. Let us know if it keeps happening.",
    },
    magic_link: {
      subject: `Your ${APP_NAME} sign-in link`,
      eyebrow: 'Sign-in link',
      title: 'Your sign-in link is ready',
      body: 'Tap the button below to sign in without typing a password.',
      button: 'Sign in',
      preview: 'Your one-tap sign-in link.',
      note: "If you didn't ask for this link, ignore this e-mail; nobody has signed in to your account.",
    },
    email_change: {
      subject: 'Confirm your new e-mail address',
      eyebrow: 'E-mail change',
      title: 'Confirm your new e-mail address',
      body: 'You asked to change the e-mail address on your account. Tap the button below to finish the change.',
      button: 'Confirm my new address',
      preview: 'Confirm your e-mail address change.',
      note: "If you didn't ask for this change, don't tap the button and write to us right away.",
    },
  },
};

export default function AuthEmail(props: AuthEmailProps) {
  const { locale } = props;
  const copy = AUTH_COPY[locale][props.kind];
  const tr = locale === 'tr';
  return (
    <Layout
      locale={locale}
      preview={copy.preview}
      eyebrow={copy.eyebrow}
      tone="grape"
      baseUrl={props.baseUrl}
      reason={tr ? `Bu e-postayı ${APP_NAME} hesabınla ilgili bir işlem yapıldığı için aldın.` : `You received this e-mail because of an action on your ${APP_NAME} account.`}
    >
      <Title>{copy.title}</Title>
      <Greeting name={null} locale={locale} />
      <P>
        {copy.body}
        {props.kind === 'email_change' && props.newEmail ? (
          <>
            {' '}{tr ? 'Yeni adres:' : 'New address:'} <strong>{props.newEmail}</strong>
          </>
        ) : null}
      </P>
      <Button href={props.actionUrl}>{copy.button}</Button>
      <P muted>
        {tr ? 'Düğme çalışmazsa bu bağlantıyı tarayıcına yapıştır:' : "If the button doesn't work, paste this link into your browser:"} {props.actionUrl}
      </P>
      <Callout tone="grape">
        {copy.note}{' '}
        {tr
          ? 'Bağlantı güvenliğin için kısa süre geçerlidir ve yalnızca bir kez kullanılabilir.'
          : 'For your security, the link expires soon and can only be used once.'}
      </Callout>
      <SignOff locale={locale} />
    </Layout>
  );
}

AuthEmail.PreviewProps = {
  locale: 'tr',
  kind: 'confirm_signup',
  actionUrl: `${PREVIEW_COMMON.baseUrl}/auth/confirm?token=ornek`,
  baseUrl: PREVIEW_COMMON.baseUrl,
} satisfies AuthEmailProps;
