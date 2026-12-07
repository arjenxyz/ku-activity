/**
 * RFC 5545 (iCalendar) output for public events. Only public event fields are used: no attendee,
 * registration or payment data ever reaches a calendar file.
 */
import { APP_NAME } from '@/lib/brand';

export const CALENDAR_TIME_ZONE = 'Europe/Istanbul';

/** The public fields of an event that a calendar entry needs. */
export type CalendarEvent = {
  id: string;
  title: string;
  description?: string | null;
  location?: string | null;
  startsAtIso: string;
  endsAtIso?: string | null;
  days?: Array<{ id: string; label: string; dateIso?: string }>;
  activities?: Array<{ dayId: string; title: string; startsAt?: string }>;
};

export type IcsOptions = {
  /** Absolute URL of the public event page. */
  url: string;
  /** Host used in UIDs (`<eventId>-<day>@<host>`); defaults to the host of `url`. */
  host?: string;
  /** DTSTAMP; defaults to now. */
  now?: Date;
};

/** One calendar occurrence, in Istanbul wall-clock time. */
export type CalendarSlot = {
  /** 1-based day number (1 for single-day events). */
  day: number;
  /** YYYYMMDD */
  date: string;
  /** HHMMSS, or null for an all-day entry. */
  start: string | null;
  end: string | null;
  /** YYYYMMDD of the end when it differs from `date` (single entry crossing midnight). */
  endDate?: string;
  /** Extra line for the description (day label and its programme). */
  note?: string;
};

const DEFAULT_DURATION_MS = 2 * 60 * 60 * 1000;
const MAX_DESCRIPTION = 1500;

const partsFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: CALENDAR_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

/** Istanbul wall-clock parts of an instant: `{ date: 'YYYYMMDD', time: 'HHMMSS' }`. */
export function istanbulParts(input: Date | string): { date: string; time: string } | null {
  const date = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return null;
  const p = Object.fromEntries(partsFormatter.formatToParts(date).map((part) => [part.type, part.value]));
  return { date: `${p.year}${p.month}${p.day}`, time: `${p.hour}${p.minute}${p.second}` };
}

/** Start and end instants of an event; a missing or non-positive end becomes start + 2 h. */
export function eventRange(event: Pick<CalendarEvent, 'startsAtIso' | 'endsAtIso'>): { start: Date; end: Date } | null {
  const start = new Date(event.startsAtIso);
  if (Number.isNaN(start.getTime())) return null;
  const parsedEnd = event.endsAtIso ? new Date(event.endsAtIso) : null;
  const end =
    parsedEnd && !Number.isNaN(parsedEnd.getTime()) && parsedEnd.getTime() > start.getTime()
      ? parsedEnd
      : new Date(start.getTime() + DEFAULT_DURATION_MS);
  return { start, end };
}

function activityTime(label: string | undefined): string | null {
  const match = /^\s*(\d{1,2})[:.](\d{2})\s*$/.exec(label ?? '');
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return `${String(hour).padStart(2, '0')}${String(minute).padStart(2, '0')}00`;
}

/**
 * Calendar slots for an event. Without planned days it is one entry from start to end. With planned
 * days it is one entry per day: every day runs from the event's start time to its end time (Istanbul),
 * except that later days start at their first programme item when it has a clock time. A day whose
 * end would not come after its start (overnight trips) becomes an all-day entry.
 */
export function calendarSlots(event: CalendarEvent): CalendarSlot[] {
  const range = eventRange(event);
  if (!range) return [];
  const start = istanbulParts(range.start)!;
  const end = istanbulParts(range.end)!;
  const days = (event.days ?? []).filter((day) => /^\d{4}-\d{2}-\d{2}/.test(day.dateIso ?? ''));

  // One planned day (or none): a single entry from start to end, which may cross midnight.
  if (days.length <= 1) {
    return [{ day: 1, date: start.date, start: start.time, endDate: end.date, end: end.time }];
  }

  return days.map((day, index) => {
    const date = (day.dateIso ?? '').slice(0, 10).replace(/-/g, '');
    const items = (event.activities ?? []).filter((activity) => activity.dayId === day.id);
    const firstTime = items.map((activity) => activityTime(activity.startsAt)).find(Boolean) ?? null;
    const dayStart = index === 0 ? start.time : (firstTime ?? start.time);
    const dayEnd = end.time;
    const programme = items
      .map((activity) => (activity.startsAt ? `${activity.startsAt} ${activity.title}` : activity.title).trim())
      .filter(Boolean);
    const note = [day.label, ...programme].filter(Boolean).join('\n');
    if (dayEnd <= dayStart) return { day: index + 1, date, start: null, end: null, note };
    return { day: index + 1, date, start: dayStart, end: dayEnd, note };
  });
}

/** Escape a TEXT value (RFC 5545 §3.3.11). */
export function escapeText(value: string): string {
  return value
    .replace(/\r\n?/g, '\n')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');
}

/** Fold a content line at 75 octets (RFC 5545 §3.1) without splitting a UTF-8 character. */
export function foldLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const out: string[] = [];
  let current = '';
  let size = 0;
  let limit = 75;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > limit) {
      out.push(current);
      current = '';
      size = 0;
      limit = 74; // continuation lines start with one space
    }
    current += char;
    size += bytes;
  }
  out.push(current);
  return out.join('\r\n ');
}

function utcStamp(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function nextDate(yyyymmdd: string): string {
  const d = new Date(Date.UTC(+yyyymmdd.slice(0, 4), +yyyymmdd.slice(4, 6) - 1, +yyyymmdd.slice(6, 8) + 1));
  return d.toISOString().slice(0, 10).replace(/-/g, '');
}

/** Istanbul has been on fixed UTC+03:00 without daylight saving since 2016. */
const VTIMEZONE = [
  'BEGIN:VTIMEZONE',
  `TZID:${CALENDAR_TIME_ZONE}`,
  `X-LIC-LOCATION:${CALENDAR_TIME_ZONE}`,
  'BEGIN:STANDARD',
  'DTSTART:19700101T000000',
  'TZOFFSETFROM:+0300',
  'TZOFFSETTO:+0300',
  'TZNAME:+03',
  'END:STANDARD',
  'END:VTIMEZONE',
];

function safeHost(url: string, host?: string): string {
  if (host) return host;
  try {
    return new URL(url).host || 'bulusuruz.local';
  } catch {
    return 'bulusuruz.local';
  }
}

/** Build the .ics document for one public event. Lines end with CRLF. */
export function buildEventIcs(event: CalendarEvent, options: IcsOptions): string {
  const host = safeHost(options.url, options.host);
  const stamp = utcStamp(options.now ?? new Date());
  const slots = calendarSlots(event);
  const baseDescription = (event.description ?? '').trim().slice(0, MAX_DESCRIPTION);
  const multi = slots.length > 1;

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//${APP_NAME}//Etkinlik Takvimi//TR`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(event.title)}`,
    `X-WR-TIMEZONE:${CALENDAR_TIME_ZONE}`,
    ...VTIMEZONE,
  ];

  for (const slot of slots) {
    const summary = multi ? `${event.title} (${slot.day}. gün)` : event.title;
    const description = [slot.note, baseDescription, options.url].filter(Boolean).join('\n\n');
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${event.id}-${slot.day}@${host}`);
    lines.push(`DTSTAMP:${stamp}`);
    if (slot.start && slot.end) {
      lines.push(`DTSTART;TZID=${CALENDAR_TIME_ZONE}:${slot.date}T${slot.start}`);
      lines.push(`DTEND;TZID=${CALENDAR_TIME_ZONE}:${slot.endDate ?? slot.date}T${slot.end}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${slot.date}`);
      lines.push(`DTEND;VALUE=DATE:${nextDate(slot.date)}`);
    }
    lines.push(`SUMMARY:${escapeText(summary)}`);
    if (event.location?.trim()) lines.push(`LOCATION:${escapeText(event.location.trim())}`);
    lines.push(`DESCRIPTION:${escapeText(description)}`);
    lines.push(`URL:${options.url}`);
    lines.push('STATUS:CONFIRMED');
    lines.push('TRANSP:OPAQUE');
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

/** File name for the download, e.g. `abana-gezisi.ics`. */
export function icsFileName(slugOrId: string): string {
  const clean = slugOrId.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return `${clean || 'etkinlik'}.ics`;
}
