import { describe, expect, it } from 'vitest';
import { buildEventIcs, calendarSlots, escapeText, foldLine, icsFileName, istanbulParts } from '@/lib/calendar/ics';

const URL = 'https://bulusuruz.example/etkinlikler/abana-gezisi';
const NOW = new Date('2027-01-02T03:04:05.000Z');

const SINGLE = {
  id: 'evt-1',
  title: 'Kahve, Tanışma; ve Sohbet',
  description: 'Satır 1\nSatır 2 \\ ters bölü',
  location: 'Kütüphane bahçesi, Giriş',
  startsAtIso: '2027-05-12T07:00:00+00:00', // 10:00 Istanbul
  endsAtIso: '2027-05-12T09:30:00+00:00', // 12:30 Istanbul
};

/** Unfold (RFC 5545 §3.1) and split into [name+params, value] pairs. */
function parse(ics: string) {
  expect(ics.endsWith('\r\n')).toBe(true);
  const physical = ics.split('\r\n').slice(0, -1);
  for (const line of physical) {
    expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(line).not.toMatch(/[\r\n]/);
  }
  const logical = ics.replace(/\r\n[ \t]/g, '').split('\r\n').slice(0, -1);
  return logical.map((line) => {
    const index = line.indexOf(':');
    return [line.slice(0, index), line.slice(index + 1)] as const;
  });
}

function events(ics: string) {
  const out: Array<Record<string, string>> = [];
  let current: Record<string, string> | null = null;
  for (const [name, value] of parse(ics)) {
    if (name === 'BEGIN' && value === 'VEVENT') current = {};
    else if (name === 'END' && value === 'VEVENT') {
      out.push(current!);
      current = null;
    } else if (current) current[name] = value;
  }
  return out;
}

describe('escapeText', () => {
  it('escapes backslash, semicolon, comma and newlines', () => {
    expect(escapeText('a\\b;c,d\ne\r\nf')).toBe('a\\\\b\\;c\\,d\\ne\\nf');
  });
});

describe('foldLine', () => {
  it('keeps short lines as they are', () => {
    expect(foldLine('SUMMARY:kısa')).toBe('SUMMARY:kısa');
  });

  it('folds at 75 octets without splitting UTF-8 characters', () => {
    const line = `DESCRIPTION:${'ğüşİöç'.repeat(40)}`;
    const folded = foldLine(line);
    const parts = folded.split('\r\n');
    expect(parts.length).toBeGreaterThan(1);
    for (const part of parts) expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75);
    for (const part of parts.slice(1)) expect(part.startsWith(' ')).toBe(true);
    expect(folded.replace(/\r\n /g, '')).toBe(line);
    expect(folded).not.toContain('�');
  });
});

describe('istanbulParts', () => {
  it('converts UTC to Istanbul wall-clock time (UTC+3, no DST)', () => {
    expect(istanbulParts('2027-01-15T21:30:00Z')).toEqual({ date: '20270116', time: '003000' });
    expect(istanbulParts('2027-07-15T09:00:00Z')).toEqual({ date: '20270715', time: '120000' });
  });
});

describe('buildEventIcs', () => {
  it('writes a valid single-day calendar with TZID, VTIMEZONE and escaped text', () => {
    const ics = buildEventIcs(SINGLE, { url: URL, now: NOW });
    const props = parse(ics);
    expect(props[0]).toEqual(['BEGIN', 'VCALENDAR']);
    expect(props.at(-1)).toEqual(['END', 'VCALENDAR']);
    expect(props).toContainEqual(['VERSION', '2.0']);
    expect(props.find(([n]) => n === 'PRODID')?.[1]).toContain('Buluşuruz');
    expect(props).toContainEqual(['TZID', 'Europe/Istanbul']);
    expect(props).toContainEqual(['TZOFFSETTO', '+0300']);

    const [vevent, ...rest] = events(ics);
    expect(rest).toHaveLength(0);
    expect(vevent.UID).toBe('evt-1-1@bulusuruz.example');
    expect(vevent.DTSTAMP).toBe('20270102T030405Z');
    expect(vevent['DTSTART;TZID=Europe/Istanbul']).toBe('20270512T100000');
    expect(vevent['DTEND;TZID=Europe/Istanbul']).toBe('20270512T123000');
    expect(vevent.SUMMARY).toBe('Kahve\\, Tanışma\\; ve Sohbet');
    expect(vevent.LOCATION).toBe('Kütüphane bahçesi\\, Giriş');
    expect(vevent.DESCRIPTION).toContain('Satır 1\\nSatır 2 \\\\ ters bölü');
    expect(vevent.URL).toBe(URL);
  });

  it('never contains attendee or organizer data', () => {
    const ics = buildEventIcs(SINGLE, { url: URL, now: NOW });
    expect(ics).not.toMatch(/ATTENDEE|ORGANIZER|MAILTO/i);
  });

  it('uses one VEVENT per planned day with stable UIDs', () => {
    const multi = {
      ...SINGLE,
      title: 'Abana Gezisi',
      startsAtIso: '2027-05-12T06:00:00+00:00', // 09:00
      endsAtIso: '2027-05-14T15:00:00+00:00', // 18:00
      days: [
        { id: 'd1', label: 'Gidiş', dateIso: '2027-05-12T00:00:00+03:00' },
        { id: 'd2', label: 'Gün 2', dateIso: '2027-05-13T00:00:00+03:00' },
        { id: 'd3', label: 'Dönüş', dateIso: '2027-05-14T00:00:00+03:00' },
      ],
      activities: [
        { dayId: 'd2', title: 'Kahvaltı', startsAt: '08:30' },
        { dayId: 'd2', title: 'Sahil yürüyüşü', startsAt: 'Öğleden sonra' },
      ],
    };
    const list = events(buildEventIcs(multi, { url: URL, host: 'bulusuruz.app', now: NOW }));
    expect(list.map((e) => e.UID)).toEqual(['evt-1-1@bulusuruz.app', 'evt-1-2@bulusuruz.app', 'evt-1-3@bulusuruz.app']);
    expect(list.map((e) => e['DTSTART;TZID=Europe/Istanbul'])).toEqual(['20270512T090000', '20270513T083000', '20270514T090000']);
    expect(list.map((e) => e['DTEND;TZID=Europe/Istanbul'])).toEqual(['20270512T180000', '20270513T180000', '20270514T180000']);
    expect(list[0].SUMMARY).toBe('Abana Gezisi (1. gün)');
    expect(list[1].DESCRIPTION).toContain('08:30 Kahvaltı\\nÖğleden sonra Sahil yürüyüşü');
  });

  it('writes all-day entries for overnight multi-day plans', () => {
    const overnight = {
      ...SINGLE,
      startsAtIso: '2027-05-12T19:00:00+00:00', // 22:00
      endsAtIso: '2027-05-13T03:00:00+00:00', // 06:00 next day
      days: [
        { id: 'd1', label: 'Gece', dateIso: '2027-05-12T00:00:00+03:00' },
        { id: 'd2', label: 'Sabah', dateIso: '2027-05-13T00:00:00+03:00' },
      ],
    };
    const list = events(buildEventIcs(overnight, { url: URL, now: NOW }));
    expect(list[0]['DTSTART;VALUE=DATE']).toBe('20270512');
    expect(list[0]['DTEND;VALUE=DATE']).toBe('20270513');
    expect(list[1]['DTEND;VALUE=DATE']).toBe('20270514');
  });

  it('spans midnight in one entry when there is at most one planned day', () => {
    const slots = calendarSlots({ ...SINGLE, startsAtIso: '2027-05-12T19:00:00Z', endsAtIso: '2027-05-13T03:00:00Z' });
    expect(slots).toEqual([{ day: 1, date: '20270512', start: '220000', endDate: '20270513', end: '060000' }]);
  });

  it('defaults to two hours when the end is missing or before the start', () => {
    const [slot] = calendarSlots({ ...SINGLE, endsAtIso: '2027-05-12T06:00:00Z' });
    expect([slot.start, slot.end]).toEqual(['100000', '120000']);
    expect(calendarSlots({ ...SINGLE, startsAtIso: 'not a date' })).toEqual([]);
  });
});

describe('icsFileName', () => {
  it('makes a safe file name', () => {
    expect(icsFileName('abana-gezisi')).toBe('abana-gezisi.ics');
    expect(icsFileName('"../x;y')).toBe('x-y.ics');
    expect(icsFileName('')).toBe('etkinlik.ics');
  });
});
