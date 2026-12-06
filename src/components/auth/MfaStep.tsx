'use client';

import { FormEvent, useEffect, useState } from 'react';
import { createClient } from '@/utils/supabase/client';
import { inputClass, labelClass, linkButtonClass, primaryButtonClass } from '@/components/auth/authStyles';
import { userErrorMessage } from '@/lib/i18n/error-messages';

type Enrolment = { factorId: string; qr: string; secret: string };

/**
 * İki adımlı doğrulama adımı (Supabase TOTP).
 * - `verify`: kayıtlı doğrulayıcı uygulamadaki 6 haneli kodu ister.
 * - `enroll`: yeni bir TOTP faktörü kurar (QR + gizli anahtar), ilk kodla doğrular.
 * Başarılı doğrulama oturumu AAL2'ye yükseltir ve `onDone` çağrılır.
 */
export function MfaStep({
  mode,
  onDone,
  onCancel,
  cancelLabel = 'Çıkış yap',
}: {
  mode: 'verify' | 'enroll';
  onDone: () => void;
  onCancel?: () => void;
  cancelLabel?: string;
}) {
  const [factorId, setFactorId] = useState<string | null>(null);
  const [enrolment, setEnrolment] = useState<Enrolment | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const supabase = createClient();
        const { data, error: listError } = await supabase.auth.mfa.listFactors();
        if (listError) throw listError;
        if (mode === 'verify') {
          const factor = data?.totp?.[0];
          if (!factor) throw new Error('Doğrulayıcı bulunamadı');
          if (active) setFactorId(factor.id);
        } else {
          // Yarım kalmış (doğrulanmamış) kurulumları temizle; yoksa yeni kayıt reddedilebilir.
          for (const factor of data?.all ?? []) {
            if (factor.factor_type === 'totp' && factor.status !== 'verified') {
              await supabase.auth.mfa.unenroll({ factorId: factor.id });
            }
          }
          const { data: enrolled, error: enrollError } = await supabase.auth.mfa.enroll({ factorType: 'totp' });
          if (enrollError) throw enrollError;
          if (active) {
            setFactorId(enrolled.id);
            setEnrolment({ factorId: enrolled.id, qr: enrolled.totp.qr_code, secret: enrolled.totp.secret });
          }
        }
      } catch (err) {
        if (active) setError(userErrorMessage(err, 'İki adımlı doğrulama başlatılamadı'));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [mode]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!factorId) return;
    const clean = code.replace(/\D/g, '');
    if (clean.length !== 6) {
      setError('6 haneli kodu gir.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const supabase = createClient();
      const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: clean });
      if (verifyError) {
        setError(/invalid|expired/i.test(verifyError.message) ? 'Kod hatalı veya süresi dolmuş. Uygulamadaki yeni kodu gir.' : userErrorMessage(verifyError));
        return;
      }
      onDone();
    } catch (err) {
      setError(userErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {mode === 'enroll' ? (
        <div className="space-y-3 text-center">
          <p className="text-sm leading-relaxed text-slate-600">
            Hesabını korumak için iki adımlı doğrulamayı kur. Google Authenticator, Microsoft Authenticator veya benzeri bir uygulamayla QR kodu okut.
          </p>
          {enrolment ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element -- Supabase'in ürettiği SVG data URL */}
              <img src={enrolment.qr} alt="İki adımlı doğrulama QR kodu" className="mx-auto h-44 w-44 rounded-2xl bg-white p-2 ring-1 ring-slate-200" />
              <p className="text-xs text-slate-500">
                QR okutamıyorsan bu anahtarı elle gir:
                <span className="mt-1 block select-all break-all font-mono text-sm text-ink">{enrolment.secret}</span>
              </p>
            </>
          ) : null}
        </div>
      ) : (
        <p className="text-center text-sm leading-relaxed text-slate-600">
          Doğrulayıcı uygulamandaki 6 haneli kodu gir.
        </p>
      )}
      <div>
        <label htmlFor="mfaCode" className={labelClass}>Doğrulama kodu</label>
        <input
          id="mfaCode"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 ]*"
          maxLength={7}
          required
          className={`${inputClass} text-center font-mono text-lg tracking-[0.3em]`}
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
      </div>
      {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p> : null}
      <button type="submit" className={primaryButtonClass} disabled={loading || !factorId}>
        {loading ? 'Bekle…' : mode === 'enroll' ? 'Kurulumu tamamla' : 'Doğrula'}
      </button>
      {onCancel ? (
        <p className="text-center">
          <button type="button" className={linkButtonClass} onClick={onCancel}>{cancelLabel}</button>
        </p>
      ) : null}
    </form>
  );
}
