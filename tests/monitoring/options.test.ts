import { describe, expect, it } from 'vitest';
import { beforeSend, DATA_COLLECTION, IGNORE_ERRORS, isExpectedError } from '@/lib/monitoring/options';

describe('isExpectedError', () => {
  it.each([
    ['UNAUTHORIZED message', new Error('UNAUTHORIZED')],
    ['FORBIDDEN message', new Error('FORBIDDEN')],
    ['coded data error', Object.assign(new Error('Kayıt bulunamadı'), { code: 'NOT_FOUND' })],
    ['AbortError', Object.assign(new Error('aborted'), { name: 'AbortError' })],
    ['ZodError', Object.assign(new Error('bad'), { name: 'ZodError' })],
    ['4xx status', Object.assign(new Error('bad request'), { status: 422 })],
  ])('ignores %s', (_label, error) => {
    expect(isExpectedError(error)).toBe(true);
  });

  it.each([
    ['plain error', new Error('relation "x" does not exist')],
    ['5xx status', Object.assign(new Error('boom'), { status: 502 })],
    ['null', null],
  ])('reports %s', (_label, error) => {
    expect(isExpectedError(error)).toBe(false);
  });
});

describe('beforeSend', () => {
  it('drops expected errors', () => {
    expect(beforeSend({ message: 'x' }, { originalException: new Error('FORBIDDEN') })).toBeNull();
  });

  it('scrubs the rest', () => {
    const out = beforeSend({ message: 'ayse@ornek.com', user: { id: '1' } }, { originalException: new Error('boom') });
    expect(out).toEqual({ message: '[redacted]' });
  });
});

describe('Sentry options', () => {
  it('collects no cookies, bodies, query strings, user info or variables', () => {
    expect(DATA_COLLECTION).toMatchObject({
      userInfo: false,
      cookies: false,
      httpBodies: [],
      urlQueryParams: false,
      stackFrameVariables: false,
      httpHeaders: { response: false },
    });
  });

  it('ignores expected error messages exactly, not as substrings', () => {
    const matches = (msg: string) =>
      IGNORE_ERRORS.some((p) => (typeof p === 'string' ? msg.includes(p) : p.test(msg)));
    expect(matches('UNAUTHORIZED')).toBe(true);
    expect(matches('Error: FORBIDDEN')).toBe(true);
    expect(matches('NEXT_REDIRECT')).toBe(true);
    expect(matches('Cannot read UNAUTHORIZED_THING of undefined')).toBe(false);
  });
});
