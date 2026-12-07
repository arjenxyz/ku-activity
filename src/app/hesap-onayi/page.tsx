'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FiCheck, FiClock, FiRefreshCw } from 'react-icons/fi';
import QRCode from 'qrcode';
import { BrandMark } from '@/components/brand/BrandMark';
import { createClient } from '@/utils/supabase/client';
import { APP_NAME, APP_TAGLINE } from '@/lib/brand';

type ApprovalState = 'checking' | 'signed-out' | 'email_unconfirmed' | 'pending' | 'inactive' | 'error';

type StatusPayload = { state?: ApprovalState; error?: string };
type CodePayload = { code?: string; expiresAt?: string; error?: string };

export default function AccountApprovalPage() {
  const router = useRouter();
  const [state, setState] = useState<ApprovalState>('checking');
  const [code, setCode] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [error, setError] = useState('');
  const [loadingCode, setLoadingCode] = useState(false);
  const codeRef = useRef('');
  const issuingRef = useRef(false);

  const issueCode = useCallback(async () => {
    if (issuingRef.current) return;
    issuingRef.current = true;
    setLoadingCode(true);
    setError('');
    try {
      const response = await fetch('/api/account-approval', { method: 'POST', cache: 'no-store' });
      const payload = (await response.json().catch(() => null)) as CodePayload | null;
      if (!response.ok || !payload?.code) throw new Error(payload?.error ?? 'Kod oluşturulamadı.');
      codeRef.current = payload.code;
      setCode(payload.code);
      setExpiresAt(payload.expiresAt ?? '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kod oluşturulamadı.');
    } finally {
      issuingRef.current = false;
      setLoadingCode(false);
    }
  }, []);

  const refreshStatus = useCallback(async (createCodeIfNeeded: boolean) => {
    try {
      const response = await fetch('/api/account-approval', { cache: 'no-store' });
      const payload = (await response.json().catch(() => null)) as StatusPayload | null;
      if (response.status === 401) {
        setState('signed-out');
        return;
      }
      if (!response.ok || !payload?.state) {
        setState('error');
        setError(payload?.error ?? 'Hesap durumu okunamadı.');
        return;
      }
      setState(payload.state);
      if (payload.state === 'approved') {
        router.replace('/');
        router.refresh();
      } else if (payload.state === 'pending' && createCodeIfNeeded && !codeRef.current) {
        await issueCode();
      }
    } catch {
      setState('error');
      setError('Bağlantı kurulamadı. Yeniden deneyebilirsin.');
    }
  }, [issueCode, router]);

  useEffect(() => {
    void refreshStatus(true);
  }, [refreshStatus]);

  useEffect(() => {
    let cancelled = false;
    setQrDataUrl('');
    if (!code) return () => { cancelled = true; };
    void QRCode.toDataURL(code, {
      width: 440,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: { dark: '#0E1548', light: '#FFFFFF' },
    }).then((dataUrl) => {
      if (!cancelled) setQrDataUrl(dataUrl);
    }).catch(() => {
      if (!cancelled) setError('QR kodu oluşturulamadı. Manuel kodu yöneticiye gösterebilirsin.');
    });
    return () => { cancelled = true; };
  }, [code]);

  useEffect(() => {
    if (state !== 'pending') return;
    const timer = window.setInterval(() => void refreshStatus(false), 15_000);
    return () => window.clearInterval(timer);
  }, [refreshStatus, state]);

  async function signOut() {
    try {
      await createClient().auth.signOut();
    } catch {
      // Let the local route change proceed if Supabase sign-out is unavailable.
    } finally {
      router.replace('/login');
      router.refresh();
    }
  }

  return (
    <main className="flex min-h-[100dvh] items-center justify-center bz-canvas px-4 py-8 text-ink">
      <section className="w-full max-w-xl rounded-[2rem] bg-white/95 p-6 text-center shadow-card ring-1 ring-grape-100/70 sm:p-10">
        <Link href="/" aria-label={APP_NAME} className="mx-auto mb-4 inline-flex">
          <BrandMark size="lg" className="ring-2 ring-[#221C46]/10" />
        </Link>
        <h1 className="font-display text-3xl font-extrabold tracking-tight">{APP_NAME}</h1>
        <p className="mt-1 text-sm text-ink-muted">{APP_TAGLINE}</p>
        <p className="mx-auto mt-5 inline-flex rounded-full bg-grape-50 px-4 py-2 text-sm font-semibold text-grape-700">
          Hesap onayı · 2. adım
        </p>

        {state === 'checking' ? (
          <p className="mt-8 text-sm text-slate-600">Hesap durumu kontrol ediliyor…</p>
        ) : null}

        {state === 'signed-out' ? (
          <div className="mt-8 space-y-4">
            <h2 className="text-xl font-bold">E-posta doğrulandıysa giriş yap</h2>
            <p className="text-sm leading-relaxed text-slate-600">
              Giriş yaptıktan sonra yönetici onayı için kişisel kodunu ve QR’ını görebilirsin.
            </p>
            <Link href="/login" className="inline-flex rounded-full bg-grape-600 px-6 py-3 font-semibold text-white shadow-soft">
              Giriş yap
            </Link>
          </div>
        ) : null}

        {state === 'email_unconfirmed' ? (
          <div className="mt-8 space-y-3">
            <h2 className="text-xl font-bold">Önce e-posta doğrulaması</h2>
            <p className="text-sm leading-relaxed text-slate-600">
              Gelen doğrulama bağlantısını aç. Ardından hesabına giriş yaparak yönetici onayı için 2. adıma geç.
            </p>
          </div>
        ) : null}

        {state === 'pending' ? (
          <div className="mt-7 space-y-5">
            <div className="grid grid-cols-2 gap-3 text-left">
              <div className="rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-800">
                <span className="flex items-center gap-2 font-semibold"><FiCheck aria-hidden /> 1. E-posta doğrulandı</span>
              </div>
              <div className="rounded-2xl bg-grape-50 p-3 text-sm text-grape-800 ring-1 ring-grape-200">
                <span className="flex items-center gap-2 font-semibold"><FiClock aria-hidden /> 2. Yönetici onayı</span>
              </div>
            </div>
            <div className="rounded-3xl bg-amber-50 px-5 py-5 text-amber-950">
              <h2 className="text-xl font-bold">Hesabın yönetici onayı bekliyor</h2>
              <p className="mt-2 text-sm leading-relaxed">
                QR’ını yöneticiye göster veya kodunu ilet. Yönetici panelindeki “Hesap onayı” ekranından
                QR’ı okutabilir ya da kodu elle girebilir. Onaylanınca bu sayfa kendiliğinden devam eder.
              </p>
            </div>
            {code ? (
              <div className="rounded-3xl border border-grape-100 bg-white p-5">
                {qrDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={qrDataUrl} alt="Yönetici hesap onayı QR kodu" width={220} height={220} className="mx-auto h-52 w-52 rounded-2xl bg-white p-2 ring-1 ring-slate-100" />
                ) : (
                  <div className="mx-auto h-52 w-52 animate-pulse rounded-2xl bg-slate-100" />
                )}
                <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-400">Tek kullanımlık kod</p>
                <p className="mt-1 break-all font-mono text-xl font-bold tracking-[0.12em] text-ink">{code}</p>
                {expiresAt ? (
                  <p className="mt-2 text-xs text-slate-500">
                    Kod {new Date(expiresAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })} saatine kadar geçerli.
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="text-sm text-slate-500">{loadingCode ? 'Onay kodun hazırlanıyor…' : 'Onay kodu henüz yüklenmedi.'}</p>
            )}
            {error ? <p className="text-sm text-red-700" role="alert">{error}</p> : null}
            <div className="flex flex-col justify-center gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => void issueCode()}
                disabled={loadingCode}
                className="inline-flex items-center justify-center gap-2 rounded-full border border-grape-200 px-5 py-3 text-sm font-semibold text-grape-700 disabled:opacity-50"
              >
                <FiRefreshCw aria-hidden /> {loadingCode ? 'Kod hazırlanıyor…' : 'Kodu yenile'}
              </button>
              <button type="button" onClick={() => void signOut()} className="text-sm font-semibold text-grape-700">
                Oturumu kapat
              </button>
            </div>
          </div>
        ) : null}

        {state === 'inactive' ? (
          <div className="mt-8 space-y-3 rounded-3xl bg-amber-50 px-5 py-6 text-amber-950">
            <h2 className="text-xl font-bold">Bu hesap şu an kullanıma kapalı</h2>
            <p className="text-sm leading-relaxed">Yöneticiyle iletişime geçerek hesabının durumunu öğrenebilirsin.</p>
          </div>
        ) : null}

        {state === 'error' ? (
          <div className="mt-8 space-y-3">
            <p className="text-sm text-red-700" role="alert">{error}</p>
            <button type="button" onClick={() => void refreshStatus(true)} className="font-semibold text-grape-700">Yeniden dene</button>
          </div>
        ) : null}
      </section>
    </main>
  );
}
