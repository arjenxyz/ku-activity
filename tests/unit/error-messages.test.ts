import { describe, expect, it } from 'vitest';
import { toErrorLocale, userErrorMessage } from '@/lib/i18n/error-messages';

const authError = (code: string | undefined, message: string, status = 400) => ({ name: 'AuthApiError', code, message, status });

describe('userErrorMessage', () => {
  it('translates Supabase "Invalid login credentials" (with and without code)', () => {
    expect(userErrorMessage(authError('invalid_credentials', 'Invalid login credentials'), null, 'tr')).toBe('E-posta veya şifre hatalı.');
    expect(userErrorMessage(authError(undefined, 'Invalid login credentials'), null, 'tr')).toBe('E-posta veya şifre hatalı.');
    expect(userErrorMessage(authError('invalid_credentials', 'Invalid login credentials'), null, 'en')).toBe('Incorrect e-mail or password.');
  });

  it.each([
    [authError('email_not_confirmed', 'Email not confirmed'), 'doğrulanmadı'],
    [authError('user_already_exists', 'User already registered', 422), 'zaten bir hesap'],
    [authError(undefined, 'User already registered', 422), 'zaten bir hesap'],
    [authError('weak_password', 'Password should be at least 6 characters.', 422), 'zayıf'],
    [authError('over_request_rate_limit', 'Request rate limit reached', 429), 'Çok fazla deneme'],
    [authError(undefined, 'For security purposes, you can only request this after 42 seconds.', 429), 'Çok fazla deneme'],
    [authError('otp_expired', 'Email link is invalid or has expired', 403), 'süresi dolmuş'],
    [{ name: 'AuthRetryableFetchError', message: 'Failed to fetch', status: 0 }, 'Sunucuya ulaşılamadı'],
    [new TypeError('Failed to fetch'), 'Sunucuya ulaşılamadı'],
    [{ code: '42501', message: 'new row violates row-level security policy for table "team_openings"' }, 'yetkin yok'],
    [{ code: '23505', message: 'duplicate key value violates unique constraint' }, 'zaten var'],
    [new Error('UNAUTHORIZED'), 'yeniden giriş'],
    [new Error('FORBIDDEN'), 'yetkin yok'],
    ['RATE_LIMITED', 'Çok fazla deneme'],
  ])('maps %o to Turkish', (input, fragment) => {
    expect(userErrorMessage(input, null, 'tr')).toContain(fragment);
  });

  it('keeps the app’s own Turkish messages on the Turkish site', () => {
    expect(userErrorMessage(new Error('Kontenjan dolu'), 'Hata', 'tr')).toBe('Kontenjan dolu');
    expect(userErrorMessage('Öğrenci numarası 9 haneli olmalı', 'Hata', 'tr')).toBe('Öğrenci numarası 9 haneli olmalı');
  });

  it('never shows unknown English or code-like text on the Turkish site', () => {
    expect(userErrorMessage(new Error('Server configuration error'), 'Kaydedilemedi', 'tr')).toBe('Kaydedilemedi');
    expect(userErrorMessage(new Error('SOMETHING_WEIRD'), 'Kaydedilemedi', 'tr')).toBe('Kaydedilemedi');
    expect(userErrorMessage(undefined, undefined, 'tr')).toBe('Bir sorun oluştu. Lütfen tekrar dene.');
    expect(userErrorMessage(null, undefined, 'en')).toBe('Something went wrong. Please try again.');
  });

  it('accepts a bilingual fallback', () => {
    const fb = { tr: 'Giriş başarısız', en: 'Sign-in failed' };
    expect(userErrorMessage(new Error('Unknown weird failure'), fb, 'en')).toBe('Unknown weird failure');
    expect(userErrorMessage(new Error('Kod eşleşmiyor'), fb, 'en')).toBe('Sign-in failed');
    expect(userErrorMessage(new Error('Unknown weird failure'), fb, 'tr')).toBe('Giriş başarısız');
  });

  it('every non-Turkish site language falls back to English', () => {
    expect(toErrorLocale('tr')).toBe('tr');
    expect(toErrorLocale('tr-TR')).toBe('tr');
    for (const l of ['en', 'de', 'ar', 'ja', undefined, null]) expect(toErrorLocale(l)).toBe('en');
  });
});
