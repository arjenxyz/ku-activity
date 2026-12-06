'use client';

import { useCallback, useEffect, useState } from 'react';
import { MfaStep } from '@/components/auth/MfaStep';
import { createClient } from '@/utils/supabase/client';
import { userErrorMessage } from '@/lib/i18n/error-messages';

type State = { loading: boolean; factorId: string | null; aal2: boolean };

/** /profil: "İki adımlı doğrulama" kartı. Herkes kurabilir; admin için zorunludur. */
export function MfaSettings() {
  const [state, setState] = useState<State>({ loading: true, factorId: null, aal2: false });
  const [enrolling, setEnrolling] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const supabase = createClient();
      const [{ data: factors }, { data: aal }] = await Promise.all([
        supabase.auth.mfa.listFactors(),
        supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      ]);
      setState({ loading: false, factorId: factors?.totp?.[0]?.id ?? null, aal2: aal?.currentLevel === 'aal2' });
    } catch {
      setState({ loading: false, factorId: null, aal2: false });
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function disable() {
    if (!state.factorId) return;
    setError(null);
    setMessage(null);
    try {
      const supabase = createClient();
      const { error: unenrollError } = await supabase.auth.mfa.unenroll({ factorId: state.factorId });
      if (unenrollError) {
        setError(userErrorMessage(unenrollError, 'Kapatmak için önce kodla giriş yapmalısın.'));
        return;
      }
      await supabase.auth.refreshSession();
      setMessage('İki adımlı doğrulama kapatıldı.');
      await refresh();
    } catch (err) {
      setError(userErrorMessage(err));
    }
  }

  return (
    <section className="rounded-[1.75rem] border border-grape-100/70 bg-white/80 p-5 shadow-sm">
      <h2 className="text-base font-semibold text-ink">İki adımlı doğrulama</h2>
      <p className="mt-1 text-sm text-slate-500">
        Girişte şifrenin yanında doğrulayıcı uygulamadaki 6 haneli kodu da istenir. Yönetici hesaplarında zorunludur.
      </p>
      {message ? <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800" role="status">{message}</p> : null}
      {error ? <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p> : null}
      <div className="mt-4">
        {state.loading ? (
          <p className="text-sm text-slate-500">Yükleniyor…</p>
        ) : enrolling ? (
          <MfaStep
            mode="enroll"
            cancelLabel="Vazgeç"
            onCancel={() => setEnrolling(false)}
            onDone={() => {
              setEnrolling(false);
              setMessage('İki adımlı doğrulama açıldı.');
              void refresh();
            }}
          />
        ) : state.factorId ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-700">Açık</span>
            <button type="button" className="text-sm font-semibold text-red-600 hover:text-red-700" onClick={() => void disable()}>
              Kapat
            </button>
          </div>
        ) : (
          <button type="button" className="bz-btn min-h-touch w-full" onClick={() => { setMessage(null); setEnrolling(true); }}>
            Kur
          </button>
        )}
      </div>
    </section>
  );
}
