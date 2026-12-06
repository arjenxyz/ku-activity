'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/utils/supabase/client';
import { cardClass } from '@/components/ui/styles';

export function PendingRegistration({
  fullName,
  studentNo,
  approvalCode,
}: {
  fullName: string;
  studentNo: string;
  approvalCode: string;
}) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => router.refresh(), 15_000);
    return () => window.clearInterval(timer);
  }, [router]);

  async function copyCode() {
    setError(null);
    try {
      await navigator.clipboard.writeText(approvalCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Kod kopyalanamadı. Kodu seçip elle kopyalayabilirsin.');
    }
  }

  async function signOut() {
    setLoading(true);
    setError(null);
    const { error: signOutError } = await createClient().auth.signOut();
    if (signOutError) {
      setError('Çıkış yapılamadı. Lütfen tekrar dene.');
      setLoading(false);
      return;
    }
    router.replace('/login');
    router.refresh();
  }

  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-[#f7f6fb] px-4 py-8">
      <section className={`${cardClass} w-full max-w-lg space-y-6 p-6 text-center sm:p-8`}>
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-[#6E56F8]">
            Kayıt incelemede
          </p>
          <h1 className="mt-2 font-display text-2xl font-extrabold text-[#221C46]">
            Merhaba, {fullName}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            E-posta adresin doğrulandı. Hesabının etkinleşmesi için ekipten bir yöneticinin yüz yüze
            veya doğrudan mesajla kaydını kontrol edip onaylaması gerekiyor.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/api/qr?code=${encodeURIComponent(approvalCode)}`}
            alt="Kayıt onay QR kodu"
            width={240}
            height={240}
            className="mx-auto h-56 w-56"
          />
          <p className="mt-3 text-xs text-slate-500">Yöneticiye QR kodunu göster veya kodu ilet.</p>
          <p className="mt-4 font-mono text-lg font-bold tracking-[0.16em] text-[#221C46]">
            {approvalCode}
          </p>
          <button
            type="button"
            className="mt-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-[#221C46] hover:bg-slate-50"
            onClick={() => void copyCode()}
          >
            {copied ? 'Kod kopyalandı' : 'Onay kodunu kopyala'}
          </button>
        </div>

        {studentNo ? <p className="text-xs text-slate-500">Öğrenci numarası: {studentNo}</p> : null}
        <p className="text-sm text-slate-600">
          Kodunu yalnızca kaydını doğrulayacak ekip üyesiyle paylaş. Ekip üyelerine ulaşmak için{' '}
          <Link href="/ekip" className="font-semibold text-[#6E56F8] underline">
            ekip sayfasını ziyaret et
          </Link>
          .
        </p>
        <p className="text-xs text-slate-500">Onay durumun otomatik olarak kontrol edilir.</p>
        {error ? <p className="text-sm text-red-700" role="alert">{error}</p> : null}
        <button
          type="button"
          disabled={loading}
          onClick={() => void signOut()}
          className="text-sm font-semibold text-slate-600 underline disabled:opacity-50"
        >
          {loading ? 'Çıkış yapılıyor…' : 'Çıkış yap'}
        </button>
      </section>
    </main>
  );
}
