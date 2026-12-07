'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BrandMark } from '@/components/brand/BrandMark';
import { cardClass } from '@/components/ui/styles';
import { ARJENHUB_CALLBACK_PATH, arjenHubPublicConfig, isOwnGateRequest } from '@/lib/auth/arjenhub-shared';

/** Sunucudan dönen kısa nedenler → kullanıcı metni. */
const FAILURE_TEXT: Record<string, string> = {
  disabled: 'ArjenHub ile giriş şu anda kapalı.',
  state: 'Güvenlik doğrulaması tutmadı. Girişi aynı tarayıcıda baştan başlat.',
  expired: 'Giriş isteğinin süresi doldu. Tekrar dene.',
  token: 'ArjenHub girişi doğrulanamadı. Tekrar dene.',
  userinfo: 'ArjenHub hesap bilgisi alınamadı.',
  unverified: 'ArjenHub hesabındaki e-posta doğrulanmamış. Önce ArjenHub uygulamasında e-postanı doğrula.',
  'no-account': 'Bu ArjenHub e-postasıyla eşleşen bir Buluşuruz hesabı yok. Önce kayıt ol, sonra ArjenHub ile giriş yapabilirsin.',
  pending: 'Hesabın yönetici onayı bekliyor.',
  inactive: 'Hesabın pasif. Yöneticiyle iletişime geç.',
  session: 'Oturum açılamadı. Biraz sonra tekrar dene.',
  access_denied: 'ArjenHub girişini iptal ettin.',
  temporarily_unavailable: 'ArjenHub şu anda yanıt vermiyor. Biraz sonra tekrar dene.',
};

type View = { kind: 'working'; text: string } | { kind: 'error'; text: string };

/**
 * ArjenHub-Sign dönüş adresi (redirect_uri).
 * - `#arjenhub_gate=1&…`: SSO, *.supabase.co HTML sunamadığı için buraya geri yollar; kapıyı
 *   (kod → onay → paylaşım) bu sayfanın yerine çizeriz. Yalnızca kendi client_id + redirect_uri'mize
 *   ait istekler çizilir; başka sitenin kapısı bu alan adında açılamaz.
 * - `?code&state`: sunucuya gönderilir, sunucu oturumu açar.
 * - `?error`: kullanıcıya açıklanır.
 */
export default function ArjenHubCallbackPage() {
  const router = useRouter();
  const [view, setView] = useState<View>({ kind: 'working', text: 'ArjenHub bağlantısı kontrol ediliyor…' });
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    const config = arjenHubPublicConfig();
    if (!config) {
      setView({ kind: 'error', text: FAILURE_TEXT.disabled });
      return;
    }

    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    if (hash.get('arjenhub_gate') === '1') {
      const redirectUri = `${window.location.origin}${ARJENHUB_CALLBACK_PATH}`;
      if (!isOwnGateRequest(hash, { clientId: config.clientId, redirectUri })) {
        history.replaceState(null, '', ARJENHUB_CALLBACK_PATH);
        setView({ kind: 'error', text: 'Bu giriş bağlantısı Buluşuruz’a ait değil.' });
        return;
      }
      hash.delete('arjenhub_gate');
      history.replaceState(null, '', ARJENHUB_CALLBACK_PATH);
      setView({ kind: 'working', text: 'ArjenHub kimlik doğrulama açılıyor…' });
      // authorize-boot.js sayfayı ArjenHub-Sign kapısıyla değiştirir (document.write).
      const script = document.createElement('script');
      script.src = `${config.ssoUrl}/authorize-boot.js?${hash.toString()}`;
      script.async = false;
      script.onerror = () => setView({ kind: 'error', text: FAILURE_TEXT.temporarily_unavailable });
      document.head.appendChild(script);
      return;
    }

    const query = new URLSearchParams(window.location.search);
    const code = query.get('code');
    const state = query.get('state');
    const error = query.get('error');
    history.replaceState(null, '', ARJENHUB_CALLBACK_PATH);

    if (error) {
      setView({ kind: 'error', text: FAILURE_TEXT[error] ?? 'ArjenHub girişi tamamlanmadı.' });
      return;
    }
    if (!code || !state) {
      router.replace('/login');
      return;
    }

    setView({ kind: 'working', text: 'Oturumun açılıyor…' });
    (async () => {
      try {
        const res = await fetch('/api/auth/arjenhub/callback', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code, state }),
        });
        const payload = (await res.json().catch(() => null)) as { next?: string; error?: string } | null;
        if (!res.ok || !payload?.next) {
          setView({ kind: 'error', text: FAILURE_TEXT[payload?.error ?? ''] ?? FAILURE_TEXT.session });
          return;
        }
        router.replace(payload.next);
        router.refresh();
      } catch {
        setView({ kind: 'error', text: 'Bağlantı hatası. İnternetini kontrol edip tekrar dene.' });
      }
    })();
  }, [router]);

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bz-canvas px-4 py-6">
      <div className={`${cardClass} flex w-full max-w-md flex-col items-center gap-4 p-8 text-center`}>
        <div className="flex items-center gap-3">
          <BrandMark size="lg" className="!h-12 !w-12" />
          <span className="text-xl font-bold text-ink-muted" aria-hidden="true">+</span>
          <Image src="/brand/arjenhub-mark.png" alt="ArjenHub" width={48} height={48} className="h-12 w-12 rounded-2xl" />
        </div>
        {view.kind === 'working' ? (
          <>
            <span className="h-7 w-7 animate-spin rounded-full border-[3px] border-grape-100 border-t-grape-600" aria-hidden="true" />
            <p className="text-sm font-medium text-ink-soft" role="status">{view.text}</p>
          </>
        ) : (
          <>
            <h1 className="font-display text-xl font-extrabold text-ink">ArjenHub ile giriş yapılamadı</h1>
            <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{view.text}</p>
            <div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-center">
              <a href="/api/auth/arjenhub/start" className="bz-btn min-h-touch px-5">Tekrar dene</a>
              <Link href="/login" className="inline-flex min-h-touch items-center justify-center rounded-full px-5 text-sm font-semibold text-grape-700 hover:text-grape-900">
                E-posta ile giriş
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
