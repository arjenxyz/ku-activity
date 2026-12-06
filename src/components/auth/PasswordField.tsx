'use client';

import { useState } from 'react';
import { FiEye, FiEyeOff } from 'react-icons/fi';
import { inputClass } from '@/components/auth/authStyles';
import { passwordStrength } from '@/lib/auth/field-checks';
import { PASSWORD_MIN } from '@/lib/auth/signup';

/** Şifre alanı: göster/gizle düğmesi; `strength` açıksa güç çubuğu ve ipucu. */
export function PasswordField({
  id,
  value,
  onChange,
  autoComplete,
  locale = 'tr',
  strength = false,
  required = true,
  error,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: 'current-password' | 'new-password';
  locale?: 'tr' | 'en';
  strength?: boolean;
  required?: boolean;
  error?: string | null;
}) {
  const [visible, setVisible] = useState(false);
  const base = strength && value ? passwordStrength(value, locale) : null;
  // Kayıt kuralı: en az PASSWORD_MIN karakter, harf ve rakam (src/lib/auth/signup.ts).
  const meter = base
    ? value.length < PASSWORD_MIN
      ? {
          ...base,
          score: 0 as const,
          label: locale === 'tr' ? 'Zayıf' : 'Weak',
          hint: locale === 'tr' ? `En az ${PASSWORD_MIN} karakter (${value.length}/${PASSWORD_MIN}).` : `At least ${PASSWORD_MIN} characters (${value.length}/${PASSWORD_MIN}).`,
        }
      : !/\p{L}/u.test(value) || !/\d/.test(value)
        ? { ...base, score: 0 as const, label: locale === 'tr' ? 'Zayıf' : 'Weak', hint: locale === 'tr' ? 'Harf ve rakam karıştır.' : 'Mix letters and digits.' }
        : base
    : null;
  const colors = ['bg-red-400', 'bg-amber-400', 'bg-lime-500', 'bg-emerald-500'];
  return (
    <div>
      <div className="relative">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required={required}
          minLength={autoComplete === 'new-password' ? PASSWORD_MIN : undefined}
          className={`${inputClass} pr-12 ${error ? '!border-red-300' : ''}`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={meter || error ? `${id}-hint` : undefined}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-ink-muted hover:text-ink"
          aria-label={visible ? (locale === 'tr' ? 'Şifreyi gizle' : 'Hide password') : locale === 'tr' ? 'Şifreyi göster' : 'Show password'}
          aria-pressed={visible}
        >
          {visible ? <FiEyeOff className="h-5 w-5" aria-hidden /> : <FiEye className="h-5 w-5" aria-hidden />}
        </button>
      </div>
      {error ? (
        <p id={`${id}-hint`} className="mt-1 text-xs text-red-600" role="alert">{error}</p>
      ) : meter ? (
        <div id={`${id}-hint`} className="mt-1.5">
          <div className="flex gap-1" aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={`h-1 flex-1 rounded-full ${i <= meter.score ? colors[meter.score] : 'bg-slate-200'}`} />
            ))}
          </div>
          <p className="mt-1 text-xs text-ink-muted">
            <span className="font-semibold text-ink">{meter.label}</span>
            {meter.hint ? ` · ${meter.hint}` : ''}
          </p>
        </div>
      ) : null}
    </div>
  );
}
