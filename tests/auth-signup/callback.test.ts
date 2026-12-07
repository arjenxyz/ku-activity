/** E-posta doğrulama dönüşü: /auth/callback sonucu her durumda net bir sayfaya yollar. */
import { describe, expect, it, vi } from 'vitest';
import { createClient } from '@/utils/supabase/server';
import { GET as callbackGET } from '@/app/auth/callback/route';
import { parseConfirmStatus, statusFromAuthError } from '@/lib/auth/confirm-result';

type Err = { message: string; code?: string } | null;

function stubCallbackClient(opts: { exchangeError?: Err; verifyError?: Err; throws?: boolean } = {}) {
  const calls = { exchange: 0, verify: [] as unknown[] };
  const client = {
    auth: {
      exchangeCodeForSession: async () => {
        calls.exchange += 1;
        if (opts.throws) throw new Error('boom');
        return { data: {}, error: opts.exchangeError ?? null };
      },
      verifyOtp: async (args: unknown) => {
        calls.verify.push(args);
        return { data: {}, error: opts.verifyError ?? null };
      },
    },
  };
  vi.mocked(createClient).mockImplementation((async () => client) as unknown as typeof createClient);
  return calls;
}

async function hit(query: string) {
  const res = await callbackGET(new Request(`https://app.example.test/auth/callback${query}`));
  expect(res.status).toBe(307);
  const loc = new URL(res.headers.get('location')!);
  return `${loc.pathname}${loc.search}`;
}

describe('/auth/callback e-posta doğrulama sonucu', () => {
  it('başarılı kod → sonuç sayfası (success)', async () => {
    const calls = stubCallbackClient();
    expect(await hit('?code=abc')).toBe('/auth/confirmed?status=success');
    expect(calls.exchange).toBe(1);
  });

  it('başka tarayıcıda açılan kod → doğrulandı, giriş yap (verified)', async () => {
    stubCallbackClient({ exchangeError: { message: 'invalid flow state', code: 'flow_state_not_found' } });
    expect(await hit('?code=abc')).toBe('/auth/confirmed?status=verified');
  });

  it('süresi dolmuş bağlantı (Supabase hata parametresi) → expired', async () => {
    stubCallbackClient();
    expect(await hit('?error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired')).toBe(
      '/auth/confirmed?status=expired',
    );
  });

  it('bilinmeyen hata parametresi → invalid', async () => {
    stubCallbackClient();
    expect(await hit('?error=server_error&error_code=unexpected')).toBe('/auth/confirmed?status=invalid');
  });

  it('parametresiz bağlantı → invalid', async () => {
    stubCallbackClient();
    expect(await hit('')).toBe('/auth/confirmed?status=invalid');
  });

  it('token_hash doğrulaması: başarı ve süresi dolmuş', async () => {
    const calls = stubCallbackClient();
    expect(await hit('?token_hash=h&type=signup')).toBe('/auth/confirmed?status=success');
    expect(calls.verify).toEqual([{ token_hash: 'h', type: 'signup' }]);
    stubCallbackClient({ verifyError: { message: 'Token has expired or is invalid', code: 'otp_expired' } });
    expect(await hit('?token_hash=h&type=signup')).toBe('/auth/confirmed?status=expired');
  });

  it('sunucu hatası → error', async () => {
    stubCallbackClient({ throws: true });
    expect(await hit('?code=abc')).toBe('/auth/confirmed?status=error');
  });

  it('şifre sıfırlama akışı eskisi gibi kalır', async () => {
    stubCallbackClient();
    expect(await hit('?code=abc&next=/auth/reset')).toBe('/auth/reset');
    stubCallbackClient({ exchangeError: { message: 'x', code: 'flow_state_not_found' } });
    expect(await hit('?code=abc&next=/auth/reset')).toBe('/login?auth=reset-link');
    expect(await hit('?error=access_denied&error_code=otp_expired&next=/auth/reset')).toBe('/login?auth=link');
  });

  it('açık site içi next korunur, dış adres yok sayılır', async () => {
    stubCallbackClient();
    expect(await hit('?code=abc&next=/etkinlikler')).toBe('/etkinlikler');
    expect(await hit('?code=abc&next=//evil.example')).toBe('/auth/confirmed?status=success');
  });
});

describe('confirm-result yardımcıları', () => {
  it('hata kodunu sonuca çevirir', () => {
    expect(statusFromAuthError('otp_expired')).toBe('expired');
    expect(statusFromAuthError(null, 'Email link is invalid or has expired')).toBe('expired');
    expect(statusFromAuthError('bad_jwt')).toBe('invalid');
  });
  it('yalnızca bilinen durumları kabul eder', () => {
    expect(parseConfirmStatus('success')).toBe('success');
    expect(parseConfirmStatus('hacked')).toBeNull();
  });
});
