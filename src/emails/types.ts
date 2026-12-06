import type { EmailEvent } from './components/ui';
import type { EmailLocale } from '@/lib/email/format';

/** Her şablonun aldığı ortak bilgiler */
export type CommonProps = {
  locale: EmailLocale;
  /** Alıcının adı (yalnızca ilk isim); bilinmiyorsa null */
  name: string | null;
  baseUrl: string;
  preferencesUrl: string | null;
  /** Yalnızca kapatılabilen e-postalarda (hatırlatmalar, değişiklikler) */
  unsubscribeUrl?: string | null;
};

export type { EmailEvent };

export const PREVIEW_BASE = 'https://bulusuruz.example';

export const PREVIEW_COMMON: CommonProps = {
  locale: 'tr',
  name: 'Ayşe',
  baseUrl: PREVIEW_BASE,
  preferencesUrl: `${PREVIEW_BASE}/eposta-tercihleri?t=ornek`,
};

export const PREVIEW_EVENT: EmailEvent = {
  title: 'Kapadokya Gün Batımı Gezisi',
  startsAt: '2027-04-17T06:30:00.000Z',
  endsAt: '2027-04-17T19:00:00.000Z',
  location: 'Otogar, 3 numaralı peron',
  url: `${PREVIEW_BASE}/etkinlikler/kapadokya-gezisi`,
};
