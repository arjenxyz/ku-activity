import { NextResponse } from 'next/server';
import { render } from 'react-email';
import { requireRole } from '@/lib/auth/require-role';
import { getEmailConfig } from '@/lib/email/config';
import { toEmailLocale } from '@/lib/email/format';
import { AUTH_KINDS, authSampleElement } from '@/lib/email/test-send';
import { buildEmail, isNotificationKind, KIND_LABELS, NOTIFICATION_KINDS, SAMPLE_NAME, SAMPLE_NOW, samplePayload } from '@/lib/email/registry';

export const dynamic = 'force-dynamic';

const HTML_HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'no-store',
  // Önizleme yalnızca örnek veriyle çalışır, gerçek kullanıcı verisi göstermez
  'Content-Security-Policy': "default-src 'none'; img-src https: data:; style-src 'unsafe-inline'; font-src https:",
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/**
 * Admin: GET /api/admin/email-preview            → şablon listesi
 *        GET /api/admin/email-preview?kind=...   → örnek veriyle HTML
 *        &format=text                            → düz metin sürümü
 *        &lang=en                                → İngilizce sürüm
 *        GET /api/admin/email-preview?auth=...   → Supabase auth şablonu (örnek bağlantıyla)
 */
export async function GET(request: Request) {
  const auth = await requireRole(['admin']);
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const kind = url.searchParams.get('kind');
  const locale = toEmailLocale(url.searchParams.get('lang'));
  const baseUrl = getEmailConfig().baseUrl;

  const authKind = url.searchParams.get('auth');
  if (authKind !== null) {
    const match = AUTH_KINDS.find((k) => k === authKind);
    if (!match) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
    const built = authSampleElement(match, locale, baseUrl);
    if (url.searchParams.get('format') === 'text') {
      const text = await render(built.element, { plainText: true });
      return new NextResponse(`Konu: ${built.subject}\n\n${text}`, {
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }
    return new NextResponse(await render(built.element), { headers: HTML_HEADERS });
  }

  if (!kind) {
    const items = NOTIFICATION_KINDS.map((k) => {
      const { subject } = buildEmail(k, samplePayload(k), { locale, baseUrl, fullName: SAMPLE_NAME, preferencesUrl: null, unsubscribeUrl: null, now: SAMPLE_NOW });
      return `<li><a href="?kind=${k}&amp;lang=${locale}">${escapeHtml(KIND_LABELS[k])}</a><br><small>${escapeHtml(subject)}</small> · <a href="?kind=${k}&amp;lang=${locale}&amp;format=text">düz metin</a></li>`;
    }).join('');
    return new NextResponse(
      `<!doctype html><html lang="tr"><meta charset="utf-8"><title>E-posta şablonları</title><body style="font-family:system-ui;max-width:720px;margin:40px auto;line-height:1.6"><h1>E-posta şablonları</h1><p><a href="?lang=tr">Türkçe</a> · <a href="?lang=en">English</a></p><ul>${items}</ul></body></html>`,
      { headers: HTML_HEADERS }
    );
  }
  if (!isNotificationKind(kind)) {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  }
  const built = buildEmail(kind, samplePayload(kind), {
    locale,
    baseUrl,
    fullName: SAMPLE_NAME,
    preferencesUrl: `${baseUrl}/eposta-tercihleri`,
    unsubscribeUrl: `${baseUrl}/eposta-tercihleri`,
    now: SAMPLE_NOW,
  });
  if (url.searchParams.get('format') === 'text') {
    const text = await render(built.element, { plainText: true });
    return new NextResponse(`Konu: ${built.subject}\n\n${text}`, {
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
  return new NextResponse(await render(built.element), { headers: HTML_HEADERS });
}
