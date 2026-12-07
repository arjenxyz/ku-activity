'use client';

import { useCallback, useEffect, useState } from 'react';

type Group = 'notification' | 'auth';
type Locale = 'tr' | 'en';
type Template = { group: Group; kind: string; label: string };
type Status = { configured: boolean; fromFallback: boolean; from: string; recipient: string | null; demo: boolean };
type RowState = { state: 'idle' | 'sending' | 'sent' | 'error'; message?: string };

const ERRORS: Record<string, string> = {
  NO_VERIFIED_EMAIL: 'Oturumunda onaylı bir e-posta yok (demo oturumundan gönderilemez).',
  EMAIL_NOT_CONFIGURED: 'RESEND_API_KEY tanımlı değil.',
  RATE_LIMITED: 'Çok hızlı gönderiyorsun, biraz bekle.',
  SEND_FAILED: 'Resend gönderimi reddetti.',
  INVALID_TEMPLATE: 'Geçersiz şablon.',
  INVALID_LOCALE: 'Geçersiz dil.',
  FORBIDDEN: 'Bu sayfa yalnızca yöneticiler için.',
  UNAUTHORIZED: 'Oturum süresi dolmuş, yeniden giriş yap.',
};

function previewUrl(t: { group: Group; kind: string }, locale: Locale) {
  const key = t.group === 'auth' ? 'auth' : 'kind';
  return `/api/admin/email-preview?${key}=${encodeURIComponent(t.kind)}&lang=${locale}`;
}

export function AdminEmailTestPanel() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [status, setStatus] = useState<Status | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [locale, setLocale] = useState<Locale>('tr');
  const [rows, setRows] = useState<Record<string, RowState>>({});
  const [selected, setSelected] = useState<Template | null>(null);
  const [previewHtml, setPreviewHtml] = useState<string>('');

  useEffect(() => {
    void (async () => {
      const res = await fetch('/api/admin/email-test', { cache: 'no-store' });
      const payload = await res.json().catch(() => null);
      if (!res.ok || !payload) {
        setLoadError(ERRORS[payload?.error] ?? 'Liste yüklenemedi.');
        return;
      }
      setTemplates(payload.templates);
      setStatus(payload.status);
      setSelected(payload.templates[0] ?? null);
    })();
  }, []);

  // Önizleme HTML'i alınıp korumalı (sandbox) bir iframe'e srcDoc olarak verilir: betik çalışmaz.
  const loadPreview = useCallback(async (t: Template, l: Locale) => {
    setPreviewHtml('');
    const res = await fetch(previewUrl(t, l), { cache: 'no-store' });
    setPreviewHtml(res.ok ? await res.text() : '<p style="font-family:sans-serif">Önizleme yüklenemedi.</p>');
  }, []);

  useEffect(() => {
    if (selected) void loadPreview(selected, locale);
  }, [selected, locale, loadPreview]);

  async function send(t: Template) {
    const id = `${t.group}:${t.kind}:${locale}`;
    setRows((r) => ({ ...r, [id]: { state: 'sending' } }));
    const res = await fetch('/api/admin/email-test', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ group: t.group, kind: t.kind, locale }),
    });
    const payload = await res.json().catch(() => null);
    if (res.ok && payload?.ok) {
      setRows((r) => ({ ...r, [id]: { state: 'sent', message: `Gönderildi → ${payload.to}` } }));
    } else {
      const base = ERRORS[payload?.error] ?? 'Gönderilemedi.';
      const extra =
        payload?.error === 'RATE_LIMITED' && payload?.retryAfterSeconds
          ? ` (${payload.retryAfterSeconds} sn)`
          : payload?.detail
            ? ` ${payload.detail}`
            : '';
      setRows((r) => ({ ...r, [id]: { state: 'error', message: base + extra } }));
    }
  }

  const canSend = Boolean(status?.configured && status?.recipient);

  const renderGroup = (group: Group, title: string) => (
    <section className="space-y-2">
      <h2 className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{title}</h2>
      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
        {templates
          .filter((t) => t.group === group)
          .map((t) => {
            const row = rows[`${t.group}:${t.kind}:${locale}`] ?? { state: 'idle' };
            const isSelected = selected?.group === t.group && selected.kind === t.kind;
            return (
              <li key={`${t.group}:${t.kind}`} className={`flex flex-wrap items-center gap-2 px-3 py-2.5 ${isSelected ? 'bg-[#F2F6FE]' : ''}`}>
                <button type="button" onClick={() => setSelected(t)} className="min-w-0 flex-1 text-left">
                  <span className="block truncate text-sm font-medium text-[#16181D]">{t.label}</span>
                  <span className="block truncate font-mono text-[11px] text-slate-500">{t.kind}</span>
                  {row.message ? (
                    <span className={`block text-xs ${row.state === 'error' ? 'text-red-600' : 'text-emerald-700'}`}>{row.message}</span>
                  ) : null}
                </button>
                <button
                  type="button"
                  onClick={() => setSelected(t)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-[#16181D] hover:bg-slate-50"
                >
                  Önizle
                </button>
                <button
                  type="button"
                  disabled={!canSend || row.state === 'sending'}
                  onClick={() => void send(t)}
                  className="rounded-lg bg-[#0A59F7] px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
                >
                  {row.state === 'sending' ? 'Gönderiliyor…' : 'Kendime gönder'}
                </button>
              </li>
            );
          })}
      </ul>
    </section>
  );

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-base font-semibold tracking-tight text-[#16181D]">E-posta testi</h1>
        <p className="mt-0.5 text-xs text-slate-500">
          Her şablonu örnek veriyle önizle ve yalnızca kendi onaylı adresine gönder. Test e-postalarının konusu
          [TEST] ile başlar; gerçek bildirim kuyruğuna yazılmaz.
        </p>
      </header>

      {loadError ? <p className="text-sm text-red-600">{loadError}</p> : null}

      {status ? (
        <div className="space-y-1 rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-600">
          <p>
            Alıcı:{' '}
            <strong className="text-[#16181D]">
              {status.recipient ?? (status.demo ? 'demo oturumunda gönderim yok' : 'onaylı e-posta bulunamadı')}
            </strong>
          </p>
          <p>
            Gönderen: <span className="font-mono">{status.from}</span>
          </p>
          {!status.configured ? (
            <p className="text-red-600">RESEND_API_KEY tanımlı değil; yalnızca önizleme çalışır.</p>
          ) : null}
          {status.fromFallback ? (
            <p className="text-amber-700">
              EMAIL_FROM tanımlı değil, Resend test göndereni (onboarding@resend.dev) kullanılıyor. Bu gönderen
              yalnızca Resend hesabının sahibinin adresine teslim eder; başka adreslere gitmesi için Resend&apos;te alan
              adı doğrulayıp EMAIL_FROM tanımla.
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="flex items-center gap-1 text-xs">
        <span className="mr-1 text-slate-500">Dil:</span>
        {(['tr', 'en'] as const).map((l) => (
          <button
            key={l}
            type="button"
            onClick={() => setLocale(l)}
            className={`rounded-full px-3 py-1 font-semibold ${locale === l ? 'bg-[#16181D] text-white' : 'border border-slate-200 text-[#16181D]'}`}
          >
            {l === 'tr' ? 'Türkçe' : 'English'}
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="space-y-4">
          {renderGroup('notification', `Bildirimler (${templates.filter((t) => t.group === 'notification').length})`)}
          {renderGroup('auth', `Hesap e-postaları (${templates.filter((t) => t.group === 'auth').length})`)}
        </div>
        <div className="lg:sticky lg:top-4 lg:self-start">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-100 px-3 py-2 text-xs font-semibold text-[#16181D]">
              Önizleme{selected ? ` · ${selected.label} · ${locale.toUpperCase()}` : ''}
            </div>
            <iframe
              title="E-posta önizlemesi"
              sandbox=""
              srcDoc={previewHtml}
              className="h-[70vh] w-full bg-[#F1F3F5]"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
