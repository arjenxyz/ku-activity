/**
 * "Add to calendar" and share links. Pure functions, safe in server and client code.
 * Only public event fields are used.
 */
import { CALENDAR_TIME_ZONE, eventRange, type CalendarEvent } from './ics';

export type CalendarLinkInput = Pick<CalendarEvent, 'title' | 'description' | 'location' | 'startsAtIso' | 'endsAtIso'>;

const MAX_DETAILS = 600;

function utcCompact(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function details(event: CalendarLinkInput, pageUrl: string): string {
  const text = (event.description ?? '').trim();
  const short = text.length > MAX_DETAILS ? `${text.slice(0, MAX_DETAILS - 1).trimEnd()}…` : text;
  return [short, pageUrl].filter(Boolean).join('\n\n');
}

/** Absolute URL of the public event page. */
export function eventPageUrl(baseUrl: string, slugOrId: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/etkinlikler/${encodeURIComponent(slugOrId)}`;
}

/** Absolute URL of the event's .ics file (Apple Calendar and every other app). */
export function icsUrl(pageUrl: string): string {
  return `${pageUrl.replace(/\/+$/, '')}/calendar.ics`;
}

/** Google Calendar "template" link. The whole event is one entry; times are sent in UTC. */
export function googleCalendarUrl(event: CalendarLinkInput, pageUrl: string): string | null {
  const range = eventRange(event);
  if (!range) return null;
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    dates: `${utcCompact(range.start)}/${utcCompact(range.end)}`,
    ctz: CALENDAR_TIME_ZONE,
    details: details(event, pageUrl),
  });
  if (event.location?.trim()) params.set('location', event.location.trim());
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/** Outlook on the web (personal accounts; work accounts are redirected by Microsoft). */
export function outlookCalendarUrl(event: CalendarLinkInput, pageUrl: string): string | null {
  const range = eventRange(event);
  if (!range) return null;
  const params = new URLSearchParams({
    path: '/calendar/action/compose',
    rru: 'addevent',
    subject: event.title,
    startdt: range.start.toISOString(),
    enddt: range.end.toISOString(),
    body: details(event, pageUrl),
  });
  if (event.location?.trim()) params.set('location', event.location.trim());
  return `https://outlook.live.com/calendar/0/action/compose?${params.toString()}`;
}

export type CalendarLinks = { google: string | null; outlook: string | null; ics: string };

export function calendarLinks(event: CalendarLinkInput, pageUrl: string): CalendarLinks {
  return {
    google: googleCalendarUrl(event, pageUrl),
    outlook: outlookCalendarUrl(event, pageUrl),
    ics: icsUrl(pageUrl),
  };
}

/** WhatsApp share link with the given text (the URL should be part of it). */
export function whatsappShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
