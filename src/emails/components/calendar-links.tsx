import * as React from 'react';
import type { EmailLocale } from '@/lib/email/format';
import { googleCalendarUrl, icsUrl } from '@/lib/calendar/links';
import { P, SmallLink, type EmailEvent } from './ui';

/** "Takvime ekle: Google Takvim · Apple / Outlook (.ics)" under the main button. */
export function CalendarLinksLine({ locale, event }: { locale: EmailLocale; event: EmailEvent }) {
  if (!event.url) return null;
  const google = googleCalendarUrl(
    { title: event.title, location: event.location ?? null, startsAtIso: event.startsAt, endsAtIso: event.endsAt ?? null },
    event.url
  );
  const t =
    locale === 'tr'
      ? { label: 'Takvime ekle:', google: 'Google Takvim', other: 'Apple / Outlook (.ics)' }
      : { label: 'Add to calendar:', google: 'Google Calendar', other: 'Apple / Outlook (.ics)' };
  return (
    <P muted>
      {t.label}{' '}
      {google ? (
        <>
          <SmallLink href={google}>{t.google}</SmallLink>
          {' · '}
        </>
      ) : null}
      <SmallLink href={icsUrl(event.url)}>{t.other}</SmallLink>
    </P>
  );
}
