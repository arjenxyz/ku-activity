'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { FiChevronDown, FiSearch } from 'react-icons/fi';
import { inputClass } from '@/components/auth/authStyles';
import {
  callingCode,
  checkPhone,
  cleanNational,
  countryOptions,
  flagEmoji,
  formatNational,
  maxNationalLength,
  phoneProblemText,
  splitInternational,
  type CountryCode,
} from '@/lib/phone';

export type PhoneValue = { country: CountryCode; national: string };

/**
 * Ülke seçicili telefon alanı. `+90…`, `0090…` yazılınca / yapıştırılınca ülke kendiliğinden
 * değişir; ulusal kısım ülkeye göre biçimlenir ve o ülkenin cep numarası uzunluğundan fazla
 * rakam kabul edilmez. Doğrulama hatası alan terk edilince (veya `showError`) gösterilir.
 */
export function PhoneField({
  id,
  value,
  onChange,
  locale = 'tr',
  required,
  showError = false,
  error: externalError,
}: {
  id: string;
  value: PhoneValue;
  onChange: (next: PhoneValue) => void;
  locale?: 'tr' | 'en';
  required?: boolean;
  showError?: boolean;
  error?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [touched, setTouched] = useState(false);
  // `+` ile yazmaya başlanınca ülke kodu çözülene kadar ham girişi gösteririz.
  const [draft, setDraft] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const options = useMemo(() => countryOptions(locale), [locale]);
  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase(locale).replace(/^\+/, '');
    if (!q) return options;
    return options.filter(
      (o) => o.name.toLocaleLowerCase(locale).includes(q) || o.dial.startsWith(q) || o.code.toLowerCase() === q
    );
  }, [options, query, locale]);

  useEffect(() => {
    if (!open) return;
    searchRef.current?.focus();
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  function handleInput(raw: string) {
    if (/^\s*(\+|00)/.test(raw)) {
      const international = splitInternational(raw, value.country);
      if (international) {
        setDraft(null);
        onChange(international);
      } else {
        setDraft(raw.replace(/[^\d+]/g, '').slice(0, 6));
        onChange({ country: value.country, national: '' });
      }
      return;
    }
    setDraft(null);
    onChange({ country: value.country, national: cleanNational(raw, value.country) });
  }

  const check = checkPhone(value.country, value.national);
  const max = maxNationalLength(value.country);
  const ownError =
    (touched || showError) && !check.ok && (value.national || showError) ? phoneProblemText(check.reason, value.country, locale) : null;
  const error = externalError ?? ownError;
  const hintId = `${id}-hint`;

  return (
    <div ref={rootRef} className="relative">
      <div
        className={`flex items-stretch overflow-hidden rounded-2xl border bg-white transition focus-within:ring-4 focus-within:ring-grape-200/60 ${
          error ? 'border-red-300' : 'border-grape-100 focus-within:border-grape-400'
        }`}
      >
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={locale === 'tr' ? 'Ülke kodu' : 'Country code'}
          onClick={() => {
            setQuery('');
            setOpen((o) => !o);
          }}
          className="flex shrink-0 items-center gap-1.5 border-r border-grape-100 bg-grape-50/60 px-3 text-sm font-semibold text-ink hover:bg-grape-50"
        >
          <span aria-hidden className="text-lg leading-none">{flagEmoji(value.country)}</span>
          <span>+{callingCode(value.country)}</span>
          <FiChevronDown className="h-4 w-4 text-ink-muted" aria-hidden />
        </button>
        <input
          ref={inputRef}
          id={id}
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          required={required}
          placeholder={value.country === 'TR' ? '534 968 5687' : formatNational(value.country, '5'.repeat(max)).replace(/5/g, '0')}
          className="min-w-0 flex-1 bg-transparent px-3 py-3 text-ink placeholder-ink-muted/60 focus:outline-none"
          value={draft ?? formatNational(value.country, value.national)}
          onChange={(e) => handleInput(e.target.value)}
          onBlur={() => setTouched(true)}
          aria-invalid={Boolean(error)}
          aria-describedby={hintId}
        />
        <span className="flex items-center pr-3 text-[11px] tabular-nums text-ink-muted" aria-hidden>
          {value.national.length}/{max}
        </span>
      </div>
      <p id={hintId} className={`mt-1 text-xs ${error ? 'text-red-600' : 'text-ink-muted'}`} role={error ? 'alert' : undefined}>
        {error ??
          (locale === 'tr'
            ? 'Yurt dışı numarası için ülke seç ya da +ülke koduyla yaz.'
            : 'Pick a country or type the number with its +country code.')}
      </p>
      {open ? (
        <div className="absolute left-0 top-full z-50 mt-1 w-full max-w-sm overflow-hidden rounded-2xl border border-grape-100 bg-white shadow-lg">
          <div className="flex items-center gap-2 border-b border-grape-100 px-3">
            <FiSearch className="h-4 w-4 text-ink-muted" aria-hidden />
            <input
              ref={searchRef}
              type="search"
              className={`${inputClass} !rounded-none !border-0 !px-0 !py-2.5 !ring-0`}
              placeholder={locale === 'tr' ? 'Ülke veya kod ara' : 'Search country or code'}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  const first = filtered[0];
                  if (first) {
                    setDraft(null);
                    onChange({ country: first.code, national: cleanNational(value.national, first.code) });
                    setOpen(false);
                    inputRef.current?.focus();
                  }
                }
              }}
            />
          </div>
          <ul role="listbox" className="max-h-64 overflow-y-auto py-1">
            {filtered.map((o) => (
              <li key={o.code} role="option" aria-selected={o.code === value.country}>
                <button
                  type="button"
                  className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-grape-50 ${
                    o.code === value.country ? 'bg-grape-50 font-semibold' : ''
                  }`}
                  onClick={() => {
                    setDraft(null);
                    onChange({ country: o.code, national: cleanNational(value.national, o.code) });
                    setOpen(false);
                    inputRef.current?.focus();
                  }}
                >
                  <span aria-hidden className="text-lg leading-none">{o.flag}</span>
                  <span className="min-w-0 flex-1 truncate text-ink">{o.name}</span>
                  <span className="tabular-nums text-ink-muted">+{o.dial}</span>
                </button>
              </li>
            ))}
            {filtered.length === 0 ? (
              <li className="px-3 py-3 text-center text-xs text-ink-muted">{locale === 'tr' ? 'Sonuç yok' : 'No results'}</li>
            ) : null}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
