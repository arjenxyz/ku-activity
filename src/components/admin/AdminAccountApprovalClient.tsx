'use client';

import { useEffect, useRef, useState } from 'react';
import {
  buildCameraConstraint,
  buildScanConfig,
  createQrScanner,
  pickCameraConfigs,
} from '@/lib/qr-scanner';
import { cardClass } from '@/components/ui/styles';
import { inputClass, primaryButtonClass } from '@/components/auth/authStyles';

type ApprovalResponse = {
  ok?: boolean;
  account?: { full_name?: string | null; email?: string | null };
  error?: string;
};

export function AdminAccountApprovalClient() {
  const [code, setCode] = useState('');
  const [scanning, setScanning] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [approved, setApproved] = useState<ApprovalResponse['account'] | null>(null);
  const scannerRef = useRef<ReturnType<typeof createQrScanner> | null>(null);
  const busyRef = useRef(false);

  useEffect(() => () => {
    void scannerRef.current?.stop().catch(() => undefined);
    scannerRef.current = null;
  }, []);

  async function stopScan() {
    await scannerRef.current?.stop().catch(() => undefined);
    scannerRef.current = null;
    setScanning(false);
  }

  async function approve(rawCode: string) {
    if (busyRef.current) return;
    busyRef.current = true;
    setLoading(true);
    setError('');
    setApproved(null);
    try {
      const response = await fetch('/api/admin/account-approvals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: rawCode.trim() }),
      });
      const payload = (await response.json().catch(() => null)) as ApprovalResponse | null;
      if (!response.ok || !payload?.ok) throw new Error(payload?.error ?? 'Hesap onaylanamadı.');
      setCode('');
      setApproved(payload.account ?? {});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Hesap onaylanamadı.');
    } finally {
      await stopScan();
      busyRef.current = false;
      setLoading(false);
    }
  }

  async function startScan() {
    setError('');
    setApproved(null);
    setScanning(true);
    try {
      const scanner = createQrScanner('account-approval-reader');
      scannerRef.current = scanner;
      const cameras = await pickCameraConfigs();
      let started = false;
      for (const camera of cameras) {
        try {
          await scanner.start(
            buildCameraConstraint(camera, false),
            buildScanConfig(false, 'embedded'),
            (decoded) => void approve(decoded.trim()),
            () => undefined,
          );
          started = true;
          break;
        } catch {
          // Try another available camera.
        }
      }
      if (!started) throw new Error('no camera');
    } catch {
      setScanning(false);
      setError('Kamera açılamadı. Kodu elle girebilirsin.');
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <section className={`${cardClass} space-y-2 p-5`}>
        <p className="text-sm leading-relaxed text-slate-600">
          Kullanıcı bu ekranda e-posta doğrulamasından sonra gösterilen QR’ı sana gösterir.
          QR’ı okut veya kısa ömürlü kodu elle gir. Onay tek kullanımlıdır.
        </p>
      </section>

      <section className={`${cardClass} space-y-3 p-4`}>
        <div id="account-approval-reader" className="overflow-hidden rounded-2xl" />
        {!scanning ? (
          <button type="button" className={primaryButtonClass} onClick={() => void startScan()}>
            Kamerayı aç ve QR okut
          </button>
        ) : (
          <button
            type="button"
            className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-[#221C46]"
            onClick={() => void stopScan()}
          >
            Kamerayı kapat
          </button>
        )}
      </section>

      <form
        className={`${cardClass} space-y-3 p-4`}
        onSubmit={(event) => {
          event.preventDefault();
          void approve(code);
        }}
      >
        <label htmlFor="account-approval-code" className="text-sm font-medium text-slate-700">
          Hesap onay kodu
        </label>
        <input
          id="account-approval-code"
          className={`${inputClass} font-mono uppercase tracking-wider`}
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder="KU-…"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
        />
        <button type="submit" disabled={!code.trim() || loading} className={primaryButtonClass}>
          {loading ? 'Onaylanıyor…' : 'Kodu doğrula ve hesabı onayla'}
        </button>
      </form>

      {error ? <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{error}</p> : null}
      {approved ? (
        <div className={`${cardClass} border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-900`} role="status">
          <p className="font-semibold">Hesap onaylandı.</p>
          <p className="mt-1">{approved.full_name || 'Yeni kullanıcı'}{approved.email ? ` · ${approved.email}` : ''}</p>
          <p className="mt-2 text-xs">Kullanıcı bekleme ekranından devam edebilir.</p>
          <button
            type="button"
            className="mt-4 font-semibold text-emerald-900 underline"
            onClick={() => {
              setApproved(null);
            }}
          >
            Başka bir hesabı onayla
          </button>
        </div>
      ) : null}
    </div>
  );
}
