'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  buildCameraConstraint,
  buildScanConfig,
  createQrScanner,
  pickCameraConfigs,
} from '@/lib/qr-scanner';
import { inputClass, labelClass, primaryButtonClass } from '@/components/auth/authStyles';
import { cardClass } from '@/components/ui/styles';

type ApprovedProfile = { full_name: string | null; student_no: string | null; role: 'student' | 'staff' };
type ApiResult = { approved?: boolean; profile?: ApprovedProfile; error?: string; pendingCount?: number };

export function AdminApprovalsClient() {
  const [code, setCode] = useState('');
  const [role, setRole] = useState<'student' | 'staff'>('student');
  const [pendingCount, setPendingCount] = useState<number | null>(null);
  const [result, setResult] = useState<ApprovedProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [loading, setLoading] = useState(false);
  const scannerRef = useRef<ReturnType<typeof createQrScanner> | null>(null);
  const busyRef = useRef(false);

  async function loadCount() {
    try {
      const response = await fetch('/api/admin/approvals', { cache: 'no-store' });
      const payload = (await response.json().catch(() => null)) as ApiResult | null;
      if (!response.ok || typeof payload?.pendingCount !== 'number') {
        setError('Bekleyen kayıt sayısı yüklenemedi.');
        return;
      }
      setPendingCount(payload.pendingCount);
    } catch {
      setError('Bekleyen kayıt sayısı yüklenemedi.');
    }
  }

  useEffect(() => {
    void loadCount();
    return () => {
      void scannerRef.current?.stop().catch(() => undefined);
      scannerRef.current = null;
    };
  }, []);

  async function stopScan() {
    await scannerRef.current?.stop().catch(() => undefined);
    scannerRef.current = null;
    setScanning(false);
  }

  async function approve(rawCode: string) {
    if (busyRef.current) return;
    const normalized = rawCode.trim().toUpperCase();
    if (!/^KU-[A-F0-9]{24}$/.test(normalized)) {
      setError('Onay kodu geçersiz. QR kodunu tara veya KU- ile başlayan kodu kontrol et.');
      return;
    }

    busyRef.current = true;
    setLoading(true);
    setError(null);
    setResult(null);
    if (scannerRef.current) await stopScan();
    try {
      const response = await fetch('/api/admin/approvals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: normalized, role }),
      });
      const payload = (await response.json().catch(() => null)) as ApiResult | null;
      if (!response.ok || !payload?.approved || !payload.profile) {
        setError(
          payload?.error === 'INVALID_APPROVAL_CODE'
            ? 'Bu kod geçersiz, daha önce kullanılmış veya kayıt artık beklemiyor.'
            : 'Kayıt onaylanamadı. Tekrar dene.'
        );
        return;
      }
      setResult(payload.profile);
      setCode('');
      await loadCount();
    } catch {
      setError('Sunucuya ulaşılamadı. Bağlantını kontrol edip tekrar dene.');
    } finally {
      setLoading(false);
      busyRef.current = false;
    }
  }

  async function submitManual(event: FormEvent) {
    event.preventDefault();
    await approve(code);
  }

  async function startScan() {
    setError(null);
    setResult(null);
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
            (decoded) => {
              void approve(decoded);
            },
            () => undefined
          );
          started = true;
          break;
        } catch {
          /* try next camera */
        }
      }
      if (!started) throw new Error('no camera');
    } catch {
      await stopScan();
      setError('Kamera açılamadı. Kodu elle girebilirsin.');
    }
  }

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-2xl font-extrabold text-[#221C46]">Kayıt onayları</h1>
        <p className="mt-1 text-sm text-slate-600">
          Başvuru sahibinin kimliğini yüz yüze veya ekip üzerinden doğruladıktan sonra QR kodunu tara
          ya da kodu elle gir. Kod işlendiğinde hesap etkinleşir.
        </p>
        <p className="mt-2 text-sm font-semibold text-[#6E56F8]">
          {pendingCount === null ? 'Bekleyen kayıtlar yükleniyor…' : `${pendingCount} bekleyen kayıt`}
        </p>
      </header>

      <section className={`${cardClass} space-y-4 p-5`}>
        {scanning ? (
          <>
            <div id="account-approval-reader" className="overflow-hidden rounded-2xl" />
            <button type="button" className={primaryButtonClass} onClick={() => void stopScan()}>
              Kamerayı durdur
            </button>
          </>
        ) : (
          <button type="button" className={primaryButtonClass} disabled={loading} onClick={() => void startScan()}>
            QR kodu tara
          </button>
        )}

        <form onSubmit={submitManual} className="space-y-3">
          <div>
            <label htmlFor="approvalRole" className={labelClass}>Hesap yetkisi</label>
            <select
              id="approvalRole"
              className={inputClass}
              value={role}
              onChange={(event) => setRole(event.target.value as 'student' | 'staff')}
              disabled={loading || scanning}
            >
              <option value="student">Öğrenci</option>
              <option value="staff">Etkinlik sorumlusu</option>
            </select>
          </div>
          <div>
            <label htmlFor="approvalCode" className={labelClass}>Manuel onay kodu</label>
            <input
              id="approvalCode"
              className={inputClass}
              value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
              placeholder="KU-…"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              maxLength={27}
              required
            />
          </div>
          <button type="submit" className={primaryButtonClass} disabled={loading || scanning}>
            {loading ? 'Kayıt onaylanıyor…' : 'Kodu doğrula ve hesabı onayla'}
          </button>
        </form>

        {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p> : null}
        {result ? (
          <p className="rounded-xl bg-emerald-50 px-3 py-3 text-sm text-emerald-900" role="status">
            <strong>{result.full_name ?? 'Kullanıcı'}</strong>
            {result.student_no ? ` · ${result.student_no}` : ''} hesabı
            {result.role === 'staff' ? ' etkinlik sorumlusu olarak' : ' öğrenci olarak'} onaylandı ve etkinleştirildi.
          </p>
        ) : null}
      </section>
    </div>
  );
}
