import * as React from 'react';
import { Button, Callout, Details, Greeting, Layout, P, SignOff, Title } from './components/ui';
import { PREVIEW_COMMON, type CommonProps } from './types';

export type OpsAlertKind = 'database_size' | 'storage_size' | 'email_budget';

export type OpsAlertProps = CommonProps & {
  alert: OpsAlertKind;
  databaseBytes: number;
  databaseAlertBytes: number;
  storageBytes: number;
  storageAlertBytes: number;
  emailFullDays: number;
  emailDailyLimit: number;
  adminUrl: string;
};

function mb(bytes: number): string {
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

/** Adminlere: ücretsiz katman sınırına yaklaşıldı (014 run_maintenance, haftada en fazla bir kez). */
export default function OpsAlert(props: OpsAlertProps) {
  const { locale } = props;
  const tr = locale === 'tr';
  const copy = {
    database_size: tr
      ? {
          title: 'Veritabanı dolmaya yaklaşıyor',
          intro: `Veritabanı ${mb(props.databaseBytes)} oldu. Ücretsiz planın sınırı 500 MB; uyarı eşiği ${mb(props.databaseAlertBytes)}.`,
          action: 'Eski etkinlikleri arşivlemek ve eski bildirim kayıtlarını temizlemek yer açar. Sınır aşılırsa veritabanı salt okunur olabilir.',
        }
      : {
          title: 'The database is filling up',
          intro: `The database is now ${mb(props.databaseBytes)}. The free plan allows 500 MB; the warning threshold is ${mb(props.databaseAlertBytes)}.`,
          action: 'Archiving old events and clearing old notification records frees space. Past the limit the database may become read-only.',
        },
    storage_size: tr
      ? {
          title: 'Dosya alanı dolmaya yaklaşıyor',
          intro: `Yüklenen dosyalar ${mb(props.storageBytes)} yer kaplıyor. Ücretsiz planın sınırı 1 GB; uyarı eşiği ${mb(props.storageAlertBytes)}.`,
          action: 'Eski dekontları ve görselleri silmek yer açar.',
        }
      : {
          title: 'File storage is filling up',
          intro: `Uploaded files now use ${mb(props.storageBytes)}. The free plan allows 1 GB; the warning threshold is ${mb(props.storageAlertBytes)}.`,
          action: 'Deleting old receipts and images frees space.',
        },
    email_budget: tr
      ? {
          title: 'Günlük e-posta hakkı sık doluyor',
          intro: `Son 7 günün ${props.emailFullDays} gününde günlük ${props.emailDailyLimit} e-postalık hak doldu. Kalan e-postalar ertesi güne kaldı.`,
          action: 'Hatırlatmaları azaltmak veya e-posta sağlayıcısının ücretli planına geçmek gerekebilir.',
        }
      : {
          title: 'The daily e-mail allowance keeps running out',
          intro: `On ${props.emailFullDays} of the last 7 days the daily allowance of ${props.emailDailyLimit} e-mails ran out. The remaining e-mails waited for the next day.`,
          action: 'You may need fewer reminders or a paid plan with the e-mail provider.',
        },
  }[props.alert];
  const c = tr
    ? {
        eyebrow: 'Sistem uyarısı',
        reason: 'Bu e-postayı yönetici olduğun için aldın. Aynı uyarı haftada en fazla bir kez gelir.',
        labels: ['Veritabanı', 'Dosyalar', 'E-posta hakkı dolan gün (7 gün)'],
        actionTitle: 'Ne yapabilirsin',
        button: 'Yönetim paneline git',
      }
    : {
        eyebrow: 'System alert',
        reason: 'You received this e-mail because you are an administrator. The same alert is sent at most once a week.',
        labels: ['Database', 'Files', 'Days the e-mail allowance ran out (7 days)'],
        actionTitle: 'What you can do',
        button: 'Open the admin panel',
      };
  return (
    <Layout locale={locale} preview={copy.title} eyebrow={c.eyebrow} tone="sun" baseUrl={props.baseUrl} preferencesUrl={null} reason={c.reason}>
      <Title>{copy.title}</Title>
      <Greeting name={props.name} locale={locale} />
      <P>{copy.intro}</P>
      <Details
        tone="sun"
        rows={[
          { label: c.labels[0], value: `${mb(props.databaseBytes)} / 500 MB` },
          { label: c.labels[1], value: `${mb(props.storageBytes)} / 1024 MB` },
          { label: c.labels[2], value: String(props.emailFullDays) },
        ]}
      />
      <Callout tone="grape" title={c.actionTitle}>{copy.action}</Callout>
      <Button href={props.adminUrl}>{c.button}</Button>
      <SignOff locale={locale} />
    </Layout>
  );
}

OpsAlert.PreviewProps = {
  ...PREVIEW_COMMON,
  alert: 'database_size',
  databaseBytes: 430 * 1024 * 1024,
  databaseAlertBytes: 400 * 1024 * 1024,
  storageBytes: 210 * 1024 * 1024,
  storageAlertBytes: 800 * 1024 * 1024,
  emailFullDays: 1,
  emailDailyLimit: 70,
  adminUrl: `${PREVIEW_COMMON.baseUrl}/admin`,
} satisfies OpsAlertProps;
