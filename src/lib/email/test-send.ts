import 'server-only';
import * as React from 'react';
import { render } from 'react-email';
import AuthEmail, { AUTH_COPY, type AuthEmailKind } from '@/emails/auth-email';
import type { EmailLocale } from './format';
import {
  buildEmail,
  KIND_LABELS,
  NOTIFICATION_KINDS,
  SAMPLE_NAME,
  SAMPLE_NOW,
  samplePayload,
  type NotificationKind,
} from './registry';

/**
 * Admin e-posta test paneli: tek bir şablonu örnek veriyle, yalnızca oturumdaki adminin
 * kendi onaylı adresine gönderir. Bildirim kuyruğuna (notification_outbox) hiç dokunmaz,
 * bu yüzden dedupe anahtarlarını ve gerçek bildirimleri etkilemez.
 */

export const AUTH_KINDS: readonly AuthEmailKind[] = ['confirm_signup', 'reset_password', 'magic_link', 'email_change'];

export const AUTH_KIND_LABELS: Record<AuthEmailKind, string> = {
  confirm_signup: 'Hesap doğrulama (Supabase)',
  reset_password: 'Şifre sıfırlama (Supabase)',
  magic_link: 'Giriş bağlantısı (Supabase)',
  email_change: 'E-posta değişikliği (Supabase)',
};

export type TestTemplate =
  | { group: 'notification'; kind: NotificationKind }
  | { group: 'auth'; kind: AuthEmailKind };

export const TEST_SUBJECT_PREFIX = '[TEST] ';

export function parseTestTemplate(group: unknown, kind: unknown): TestTemplate | null {
  if (group === 'notification' && typeof kind === 'string' && (NOTIFICATION_KINDS as readonly string[]).includes(kind)) {
    return { group, kind: kind as NotificationKind };
  }
  if (group === 'auth' && typeof kind === 'string' && (AUTH_KINDS as readonly string[]).includes(kind)) {
    return { group, kind: kind as AuthEmailKind };
  }
  return null;
}

export function listTestTemplates() {
  return [
    ...NOTIFICATION_KINDS.map((kind) => ({ group: 'notification' as const, kind, label: KIND_LABELS[kind] })),
    ...AUTH_KINDS.map((kind) => ({ group: 'auth' as const, kind, label: AUTH_KIND_LABELS[kind] })),
  ];
}

/** Supabase auth şablonlarının önizlemesi: bağlantılar örnek, işlem yapmayan adreslere gider. */
export function authSampleElement(kind: AuthEmailKind, locale: EmailLocale, baseUrl: string) {
  return {
    subject: AUTH_COPY[locale][kind].subject,
    element: React.createElement(AuthEmail, {
      kind,
      locale,
      baseUrl,
      actionUrl: `${baseUrl}/login`,
      newEmail: kind === 'email_change' ? 'yeni-adres@example.com' : undefined,
    }),
  };
}

export async function renderTestEmail(
  template: TestTemplate,
  locale: EmailLocale,
  opts: { baseUrl: string; fullName: string | null }
): Promise<{ subject: string; html: string; text: string }> {
  const built =
    template.group === 'auth'
      ? authSampleElement(template.kind, locale, opts.baseUrl)
      : buildEmail(template.kind, samplePayload(template.kind), {
          locale,
          baseUrl: opts.baseUrl,
          fullName: opts.fullName ?? SAMPLE_NAME,
          preferencesUrl: `${opts.baseUrl}/eposta-tercihleri`,
          unsubscribeUrl: `${opts.baseUrl}/eposta-tercihleri`,
          now: SAMPLE_NOW,
        });
  const [html, text] = await Promise.all([
    render(built.element),
    render(built.element, { plainText: true }),
  ]);
  return { subject: `${TEST_SUBJECT_PREFIX}${built.subject}`, html, text };
}

/* ---------- Hız sınırı (kullanıcı başına, bellek içi) ---------- */

export const TEST_SEND_LIMITS = [
  { windowMs: 60_000, max: 5 },
  { windowMs: 60 * 60_000, max: 40 },
] as const;

const STORE_KEY = '__emsEmailTestSends';

function sends(): Map<string, number[]> {
  const g = globalThis as Record<string, unknown>;
  if (!(g[STORE_KEY] instanceof Map)) g[STORE_KEY] = new Map<string, number[]>();
  return g[STORE_KEY] as Map<string, number[]>;
}

/**
 * true ise gönderime izin verilir ve deneme kaydedilir. Sunucusuz ortamda her örneğin kendi
 * sayacı vardır; bu yüzden üst sınır yaklaşık bir korumadır (alıcı zaten yalnızca adminin kendisi).
 */
export function takeTestSendSlot(userId: string, now: number = Date.now()): { ok: true } | { ok: false; retryAfterSeconds: number } {
  const longest = Math.max(...TEST_SEND_LIMITS.map((l) => l.windowMs));
  const history = (sends().get(userId) ?? []).filter((t) => now - t < longest);
  for (const limit of TEST_SEND_LIMITS) {
    const inWindow = history.filter((t) => now - t < limit.windowMs);
    if (inWindow.length >= limit.max) {
      const oldest = Math.min(...inWindow);
      return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((oldest + limit.windowMs - now) / 1000)) };
    }
  }
  history.push(now);
  sends().set(userId, history);
  return { ok: true };
}
