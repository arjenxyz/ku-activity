import { NextResponse } from 'next/server';
import { Resend } from 'resend';
import { suppressEmailAddress } from '@/lib/email/supabase-store';

export const dynamic = 'force-dynamic';

/**
 * Resend webhook'u (Resend panelinde email.bounced, email.complained olaylarıyla kurulur).
 * Kalıcı bounce veya spam şikâyeti gelen adres "suppressed" olur ve bir daha e-posta almaz.
 * İmza RESEND_WEBHOOK_SECRET ile doğrulanır; doğrulanamayan istek 400 alır.
 */
export async function POST(request: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET?.trim();
  if (!secret) {
    return NextResponse.json({ error: 'NOT_CONFIGURED' }, { status: 503 });
  }
  const payload = await request.text();
  let event: { type: string; data?: { to?: string[]; bounce?: { type?: string } } };
  try {
    // Gönderim yapmayacağımız için API anahtarı gerekmiyor; imza doğrulaması yerel.
    const resend = new Resend('re_webhook_verify_only');
    event = resend.webhooks.verify({
      payload,
      headers: {
        id: request.headers.get('svix-id') ?? '',
        timestamp: request.headers.get('svix-timestamp') ?? '',
        signature: request.headers.get('svix-signature') ?? '',
      },
      webhookSecret: secret,
    }) as typeof event;
  } catch {
    return NextResponse.json({ error: 'INVALID_SIGNATURE' }, { status: 400 });
  }

  const recipients = event.data?.to ?? [];
  let reason: string | null = null;
  if (event.type === 'email.complained') reason = 'complaint';
  if (event.type === 'email.bounced' && (event.data?.bounce?.type ?? '').toLowerCase() === 'permanent') {
    reason = 'hard_bounce';
  }
  if (reason) {
    try {
      for (const to of recipients) await suppressEmailAddress(to, reason);
    } catch (err) {
      console.error('[webhooks/resend]', err instanceof Error ? err.message : err);
      // 500 → Resend olayı yeniden dener
      return NextResponse.json({ error: 'SUPPRESS_FAILED' }, { status: 500 });
    }
  }
  return NextResponse.json({ ok: true, suppressed: reason ? recipients.length : 0 });
}
