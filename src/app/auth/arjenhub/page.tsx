'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { BrandMark } from '@/components/brand/BrandMark';
import { cardClass } from '@/components/ui/styles';

const SSO_BASE = (process.env.NEXT_PUBLIC_ARJENHUB_SSO_URL ?? '').trim().replace(/\/+$/, '');

type Phase = 'working' | 'denied' | 'error';

/**
 * ArjenHub-Sign dönüş sayfası (redirect_uri).
 * 1) *.supabase.co HTML sunamadığı için ArjenHub önce buraya `#arjenhub_gate=1&…` ile döner;
 *    bu sayfa ArjenHub'ın kendi kapı betiğini (authorize-boot.js) yükler ve kapı ekrana çizilir.
 * 2) Doğrulama kodu + uygulamada onaydan sonra `?code=&state=` ile tekrar buraya döner;
 *    kod sunucuya gönderilir, sunucu oturumu açar.
 */
export default function ArjenHubCallbackPage() {
  const [phase, setPhase] = useState<Phase>('working');

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    if (hash.get('arjenhub_gate') === '1') {
      if (!SSO_BASE) {
        setPhase('error');
        return;
      }
      window.history.replaceState({}, '', window.location.pathname);
      const script = document.createElement('script');
      script.src = `${SSO_BASE}/authorize-boot.js?${hash.toString()}`;
      script.async = false;
      script.onerror = () => setPhase('error');
      document.head.appendChild(script);
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const state = params.get('state');
    window.history.replaceState({}, '', window.location.pathname);

    if (params.get('error')) {
      setPhase('denied');
      return;
    }
    if (!code || !state) {
      window.location.replace('/login');
      return;
    }

    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/auth/arjenhub/complete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code, state }),
          credentials: 'same-origin',
        });
        const payload = (await res.json().catch(() => null)) as { redirect?: string } | null;
        const redirect = payload?.redirect;
        if (active && redirect && redirect.startsWith('/') && !redirect.startsWith('//')) {
          window.location.replace(redirect);
          return;
        }
        if (active) setPhase('error');
      } catch {
        if (active) setPhase('error');
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bz-canvas px-4 py-6">
      <div className={`${cardClass} flex w-full max-w-sm flex-col items-center p-8 text-center`}>
        <BrandMark size="lg" className="!h-14 !w-14" />
        {phase === 'working' ? (
          <>
            <span
              className="mt-6 inline-block h-8 w-8 animate-spin rounded-full border-[3px] border-grape-100 border-t-grape-500"
              aria-hidden="true"
            />
            <p className="mt-4 text-sm font-semibold text-ink" role="status">
              ArjenHub ile giriş yapılıyor…
            </p>
            <p className="mt-1 text-xs text-ink-muted">Bu pencereyi kapatma.</p>
          </>
        ) : (
          <>
            <p className="mt-6 text-sm font-semibold text-ink" role="alert">
              {phase === 'denied' ? 'Giriş isteği ArjenHub uygulamasında reddedildi.' : 'ArjenHub ile giriş tamamlanamadı.'}
            </p>
            <Link href="/login" className="bz-btn mt-6 w-full min-h-touch">
              Giriş sayfasına dön
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
