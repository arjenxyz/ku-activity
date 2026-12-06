import { describe, expect, it } from 'vitest';
import { REDACTED, scrubEvent, scrubString, scrubUrl, scrubValue } from '@/lib/monitoring/scrub';

const JWT =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwiZW1haWwiOiJheXNlQG9ybmVrLmNvbSJ9.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';
const UUID = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b';

describe('scrubString', () => {
  it.each([
    ['e-mail', 'Kayıt başarısız: ayse.yilmaz+test@ornek.edu.tr', 'ayse.yilmaz'],
    ['TR mobile', 'Telefon 0532 123 45 67 geçersiz', '123 45 67'],
    ['TR mobile no spaces', 'phone=5321234567', '5321234567'],
    ['international phone', 'Arayan +90 (532) 123-45-67', '123-45-67'],
    ['IBAN with spaces', 'IBAN TR33 0006 1005 1978 6457 8413 26 eşleşmedi', '0006 1005'],
    ['IBAN compact', 'iban:TR330006100519786457841326', 'TR330006100519786457841326'],
    ['UUID', `registration ${UUID} not found`, UUID],
    ['JWT', `token ${JWT} expired`, 'eyJhbGci'],
    ['Bearer', 'Authorization: Bearer abc.def-123', 'abc.def-123'],
    ['long token', 'link imzası 9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08', '9f86d081'],
  ])('redacts %s', (_label, input, secret) => {
    const out = scrubString(input);
    expect(out).toContain(REDACTED);
    expect(out).not.toContain(secret);
  });

  it('keeps harmless text, short numbers and line numbers', () => {
    const text = 'TypeError: Cannot read properties of undefined (reading "fee") at route.ts:42:13, 3 kayıt';
    expect(scrubString(text)).toBe(text);
  });
});

describe('scrubUrl', () => {
  it('drops the query string and fragment and redacts ids in the path', () => {
    expect(scrubUrl(`https://bulusuruz.app/api/registrations/${UUID}?token=abc&email=a@b.co#x`)).toBe(
      `https://bulusuruz.app/api/registrations/${REDACTED}`
    );
  });
});

describe('scrubValue', () => {
  it('redacts known personal fields whatever the value looks like', () => {
    const out = scrubValue({
      studentNumber: 'AB12',
      student_number: '20231234',
      ogrenciNo: 'X9',
      full_name: 'Ayşe Yılmaz',
      phone: '1',
      password: 'hunter2',
      iban: 'x',
      nested: { email: 'kisa', count: 3, note: 'ok' },
      list: [{ token: 'abc' }],
    }) as Record<string, unknown>;
    expect(out).toEqual({
      studentNumber: REDACTED,
      student_number: REDACTED,
      ogrenciNo: REDACTED,
      full_name: REDACTED,
      phone: REDACTED,
      password: REDACTED,
      iban: REDACTED,
      nested: { email: REDACTED, count: 3, note: 'ok' },
      list: [{ token: REDACTED }],
    });
  });
});

describe('scrubEvent', () => {
  function realisticEvent() {
    return {
      event_id: 'abc',
      level: 'error',
      message: 'Kullanıcı ayse@ornek.com için ödeme hatası',
      user: { id: UUID, email: 'ayse@ornek.com', ip_address: '85.1.2.3' },
      server_name: 'ip-10-0-0-1',
      request: {
        url: `https://bulusuruz.vercel.app/api/payments/claims?registrationId=${UUID}`,
        method: 'POST',
        query_string: `registrationId=${UUID}`,
        cookies: { 'sb-access-token': JWT, ems_demo_role: 'admin' },
        data: { iban: 'TR330006100519786457841326', studentNumber: '20231234' },
        headers: {
          Cookie: `sb-access-token=${JWT}`,
          Authorization: `Bearer ${JWT}`,
          'x-vercel-cron-secret': 'supersecret',
          'x-forwarded-for': '85.1.2.3',
          'user-agent': 'Mozilla/5.0',
          referer: `https://bulusuruz.vercel.app/qr?token=${UUID}`,
        },
      },
      exception: {
        values: [
          {
            type: 'Error',
            value: `Dekont IBAN TR33 0006 1005 1978 6457 8413 26 ile eşleşmedi (kayıt ${UUID}, tel 0532 123 45 67)`,
            stacktrace: { frames: [{ filename: 'app:///route.js', lineno: 10, vars: { email: 'ayse@ornek.com' } }] },
          },
        ],
      },
      breadcrumbs: [
        { category: 'fetch', data: { url: `/api/registrations/${UUID}?x=1`, method: 'GET' } },
        { category: 'ui.input', message: 'input[name=email] ayse@ornek.com' },
      ],
      extra: { body: { email: 'ayse@ornek.com', phone: '+905321234567' }, attempt: 2 },
      contexts: {
        os: { name: 'Android' },
        browser: { name: 'Chrome' },
        custom: { name: 'Ayşe', jwt: JWT },
      },
      tags: { route: '/api/payments/claims', email: 'ayse@ornek.com' },
    };
  }

  it('removes every personal field from a realistic payload', () => {
    const out = scrubEvent(realisticEvent());
    const json = JSON.stringify(out);
    for (const secret of [
      'ayse@ornek.com',
      'ayse',
      UUID,
      'TR33',
      '0006 1005',
      '20231234',
      '0532',
      '5321234567',
      'eyJ',
      'supersecret',
      '85.1.2.3',
      'ems_demo_role',
      'Ayşe',
      'registrationId',
      'ip-10-0-0-1',
    ]) {
      expect(json, `leaked ${secret}`).not.toContain(secret);
    }
  });

  it('keeps what is needed to debug', () => {
    const out = scrubEvent(realisticEvent());
    expect(out.request.method).toBe('POST');
    expect(out.request.url).toBe('https://bulusuruz.vercel.app/api/payments/claims');
    expect(out.request.headers).toEqual({
      'user-agent': 'Mozilla/5.0',
      referer: 'https://bulusuruz.vercel.app/qr',
    });
    expect(out.exception.values[0].type).toBe('Error');
    expect(out.exception.values[0].stacktrace.frames[0]).toEqual({ filename: 'app:///route.js', lineno: 10 });
    expect(out.contexts.os).toEqual({ name: 'Android' });
    expect(out.contexts.browser).toEqual({ name: 'Chrome' });
    expect(out.contexts.custom).toEqual({ name: REDACTED, jwt: REDACTED });
    expect(out.tags.route).toBe('/api/payments/claims');
    expect(out.extra.attempt).toBe(2);
    expect(out.breadcrumbs[0].data).toEqual({ url: `/api/registrations/${REDACTED}`, method: 'GET' });
  });

  it('never throws on odd shapes', () => {
    expect(() => scrubEvent({})).not.toThrow();
    expect(() => scrubEvent({ request: {}, exception: { values: [{}] }, breadcrumbs: [] })).not.toThrow();
    const circular: Record<string, unknown> = { a: 1 };
    circular.self = circular;
    expect(() => scrubEvent({ extra: circular })).not.toThrow();
  });
});
