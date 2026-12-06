import * as React from 'react';
import { Button, Callout, Greeting, Layout, P, SignOff, Title } from './components/ui';
import { APP_NAME } from '@/lib/brand';
import { PREVIEW_COMMON } from './types';

/**
 * Supabase Auth e-postaları (kayıt doğrulama, şifre sıfırlama, sihirli bağlantı, e-posta değişikliği).
 * Bunlar Supabase tarafından gönderilir; `npm run email:export` ile Go şablon değişkenli HTML'e
 * çevrilip supabase/templates/ altına yazılır ve Supabase panelinde (veya config.toml) kullanılır.
 */
export type AuthEmailKind = 'confirm_signup' | 'reset_password' | 'magic_link' | 'email_change';

export type AuthEmailProps = {
  kind: AuthEmailKind;
  /** Supabase için `{{ .ConfirmationURL }}` */
  actionUrl: string;
  /** e-posta değişikliğinde yeni adres, Supabase için `{{ .NewEmail }}` */
  newEmail?: string;
  baseUrl: string;
};

const COPY: Record<AuthEmailKind, { eyebrow: string; title: string; body: string; button: string; preview: string; note: string }> = {
  confirm_signup: {
    eyebrow: 'Hesap doğrulama',
    title: `${APP_NAME}’a hoş geldin!`,
    body: 'Hesabını açtın, şimdi tek bir adım kaldı: bu e-posta adresinin sana ait olduğunu doğrula. Sonra etkinliklere iki dokunuşla kayıt olabilirsin.',
    button: 'E-postamı doğrula',
    preview: 'Hesabını doğrula ve etkinliklere katılmaya başla.',
    note: 'Bu hesabı sen açmadıysan bu e-postayı görmezden gelebilirsin; doğrulanmayan hesap kullanılamaz.',
  },
  reset_password: {
    eyebrow: 'Şifre sıfırlama',
    title: 'Şifreni mi unuttun? Olur böyle şeyler.',
    body: 'Hesabın için bir şifre sıfırlama isteği aldık. Aşağıdaki düğmeyle yeni şifreni belirleyebilirsin.',
    button: 'Yeni şifre belirle',
    preview: 'Şifreni sıfırlamak için bağlantın burada.',
    note: 'Bu isteği sen yapmadıysan şifren değişmedi; bu e-postayı silebilirsin. Sık tekrar ederse bize haber ver.',
  },
  magic_link: {
    eyebrow: 'Giriş bağlantısı',
    title: 'Giriş bağlantın hazır',
    body: 'Şifre yazmadan giriş yapmak için aşağıdaki düğmeye dokunman yeterli.',
    button: 'Giriş yap',
    preview: 'Tek dokunuşla giriş bağlantın.',
    note: 'Bu bağlantıyı sen istemediysen e-postayı görmezden gel; kimse hesabına girmedi.',
  },
  email_change: {
    eyebrow: 'E-posta değişikliği',
    title: 'Yeni e-posta adresini doğrula',
    body: 'Hesabındaki e-posta adresini değiştirmek istedin. Değişikliği tamamlamak için aşağıdaki düğmeye dokun.',
    button: 'Yeni adresimi doğrula',
    preview: 'E-posta adresi değişikliğini onayla.',
    note: 'Bu değişikliği sen istemediysen düğmeye dokunma ve bize hemen yaz.',
  },
};

export default function AuthEmail(props: AuthEmailProps) {
  const copy = COPY[props.kind];
  return (
    <Layout
      preview={copy.preview}
      eyebrow={copy.eyebrow}
      tone="grape"
      baseUrl={props.baseUrl}
      reason={`Bu e-postayı ${APP_NAME} hesabınla ilgili bir işlem yapıldığı için aldın.`}
    >
      <Title>{copy.title}</Title>
      <Greeting name={null} />
      <P>
        {copy.body}
        {props.kind === 'email_change' && props.newEmail ? (
          <>
            {' '}Yeni adres: <strong>{props.newEmail}</strong>
          </>
        ) : null}
      </P>
      <Button href={props.actionUrl}>{copy.button}</Button>
      <P muted>Düğme çalışmazsa bu bağlantıyı tarayıcına yapıştır: {props.actionUrl}</P>
      <Callout tone="grape">{copy.note} Bağlantı güvenliğin için kısa süre geçerlidir ve yalnızca bir kez kullanılabilir.</Callout>
      <SignOff />
    </Layout>
  );
}

AuthEmail.PreviewProps = {
  kind: 'confirm_signup',
  actionUrl: `${PREVIEW_COMMON.baseUrl}/auth/confirm?token=ornek`,
  baseUrl: PREVIEW_COMMON.baseUrl,
} satisfies AuthEmailProps;
