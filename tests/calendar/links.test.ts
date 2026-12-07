import { describe, expect, it } from 'vitest';
import { calendarLinks, eventPageUrl, googleCalendarUrl, icsUrl, outlookCalendarUrl, whatsappShareUrl } from '@/lib/calendar/links';

const PAGE = 'https://bulusuruz.example/etkinlikler/abana-gezisi';
const EVENT = {
  title: 'Abana & Sahil',
  description: 'Deniz kenarında bir gün.',
  location: 'Abana, Kastel',
  startsAtIso: '2027-05-12T09:00:00+03:00',
  endsAtIso: '2027-05-12T18:00:00+03:00',
};

describe('calendar links', () => {
  it('builds the event page and .ics URLs', () => {
    expect(eventPageUrl('https://bulusuruz.example/', 'abana gezisi')).toBe('https://bulusuruz.example/etkinlikler/abana%20gezisi');
    expect(icsUrl(PAGE)).toBe(`${PAGE}/calendar.ics`);
  });

  it('builds a Google Calendar template URL with UTC dates', () => {
    const url = new URL(googleCalendarUrl(EVENT, PAGE)!);
    expect(url.origin + url.pathname).toBe('https://calendar.google.com/calendar/render');
    expect(url.searchParams.get('action')).toBe('TEMPLATE');
    expect(url.searchParams.get('text')).toBe('Abana & Sahil');
    expect(url.searchParams.get('dates')).toBe('20270512T060000Z/20270512T150000Z');
    expect(url.searchParams.get('ctz')).toBe('Europe/Istanbul');
    expect(url.searchParams.get('location')).toBe('Abana, Kastel');
    expect(url.searchParams.get('details')).toContain(PAGE);
  });

  it('builds an Outlook web compose URL', () => {
    const url = new URL(outlookCalendarUrl(EVENT, PAGE)!);
    expect(url.hostname).toBe('outlook.live.com');
    expect(url.searchParams.get('subject')).toBe('Abana & Sahil');
    expect(url.searchParams.get('startdt')).toBe('2027-05-12T06:00:00.000Z');
    expect(url.searchParams.get('enddt')).toBe('2027-05-12T15:00:00.000Z');
    expect(url.searchParams.get('rru')).toBe('addevent');
  });

  it('returns null calendar links for an invalid start and keeps the .ics link', () => {
    const links = calendarLinks({ ...EVENT, startsAtIso: '' }, PAGE);
    expect(links).toEqual({ google: null, outlook: null, ics: `${PAGE}/calendar.ics` });
  });

  it('encodes WhatsApp text', () => {
    expect(whatsappShareUrl('Abana & Sahil\nhttps://x.y/z?a=1')).toBe(
      'https://wa.me/?text=Abana%20%26%20Sahil%0Ahttps%3A%2F%2Fx.y%2Fz%3Fa%3D1'
    );
  });
});
