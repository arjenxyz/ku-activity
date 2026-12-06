import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/require-role';
import { getSessionIdentity } from '@/lib/auth/get-profile';
import type { SiteSession } from '@/lib/auth/get-site-session';
import { getEmailConfig } from '@/lib/email/config';
import { toEmailLocale } from '@/lib/email/format';
import { createResendSender } from '@/lib/email/resend-sender';
import { listTestTemplates, parseTestTemplate, renderTestEmail, takeTestSendSlot } from '@/lib/email/test-send';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return NextResponse.json(body, { status, headers: { ...NO_STORE, ...headers } });
}

/**
 * Alıcı her zaman oturumdaki kullanıcının Supabase Auth'ta onaylanmış e-postasıdır.
 * İstekten adres alınmaz; profil tablosundaki düzenlenebilir `email` alanı da kullanılmaz.
 * Demo oturumlarının Auth kullanıcısı yoktur, bu yüzden null döner.
 */
async function verifiedOwnEmail(user: SiteSession): Promise<string | null> {
  if (user.demo) return null;
  const identity = await getSessionIdentity().catch(() => null);
  if (!identity || identity.authUser.id !== user.userId) return null;
  const { email, email_confirmed_at } = identity.authUser;
  return email && email_confirmed_at ? email : null;
}

/** Admin: GET /api/admin/email-test → şablon listesi ve gönderim durumu */
export async function GET() {
  const auth = await requireRole(['admin']);
  if (!auth.ok) return auth.response;
  const config = getEmailConfig();
  return json({
    templates: listTestTemplates(),
    status: {
      configured: Boolean(config.apiKey),
      fromFallback: !process.env.EMAIL_FROM?.trim(),
      from: config.from,
      recipient: await verifiedOwnEmail(auth.user),
      demo: auth.user.demo,
    },
  });
}

/**
 * Admin: POST /api/admin/email-test { group: 'notification' | 'auth', kind, locale: 'tr' | 'en' }
 * Seçilen tek şablonu örnek veriyle, konu başında [TEST] ile adminin kendi adresine yollar.
 */
export async function POST(request: Request) {
  const auth = await requireRole(['admin']);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const template = parseTestTemplate(body?.group, body?.kind);
  if (!template) return json({ error: 'INVALID_TEMPLATE' }, 400);
  if (body?.locale !== 'tr' && body?.locale !== 'en') return json({ error: 'INVALID_LOCALE' }, 400);
  const locale = toEmailLocale(body.locale);

  const to = await verifiedOwnEmail(auth.user);
  if (!to) return json({ error: 'NO_VERIFIED_EMAIL' }, 403);

  const config = getEmailConfig();
  if (!config.apiKey) return json({ error: 'EMAIL_NOT_CONFIGURED' }, 503);

  const slot = takeTestSendSlot(auth.user.userId);
  if (!slot.ok) {
    return json({ error: 'RATE_LIMITED', retryAfterSeconds: slot.retryAfterSeconds }, 429, {
      'Retry-After': String(slot.retryAfterSeconds),
    });
  }

  const email = await renderTestEmail(template, locale, { baseUrl: config.baseUrl, fullName: auth.user.name });
  const result = await createResendSender(config).send({
    to,
    subject: email.subject,
    html: email.html,
    text: email.text,
    headers: { 'X-Entity-Ref-ID': randomUUID(), 'X-Bulusuruz-Test': '1' },
    tags: [
      { name: 'category', value: 'test' },
      { name: 'template', value: template.kind },
    ],
    idempotencyKey: `email-test/${randomUUID()}`,
  });

  // Kayıt: adres yazılmaz; kim, hangi şablon, Resend kimliği.
  console.info(
    JSON.stringify({
      event: 'email_test_send',
      userId: auth.user.userId,
      group: template.group,
      kind: template.kind,
      locale,
      ok: 'id' in result,
      resendId: 'id' in result ? result.id : null,
    })
  );

  if ('error' in result) return json({ error: 'SEND_FAILED', detail: result.error }, 502);
  return json({ ok: true, id: result.id, to, subject: email.subject });
}
