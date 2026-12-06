import 'server-only';
import { APP_NAME } from '@/lib/brand';
import { getAppBaseUrl } from '@/lib/app-url';

/**
 * E-posta ayarları (yalnızca sunucu). Hiçbiri istemciye çıkmaz.
 *
 * RESEND_API_KEY        Resend API anahtarı (yalnızca "Sending access" yeterli)
 * EMAIL_FROM            Gönderen, ör. `Buluşuruz <merhaba@bildirim.ornek.com>` (doğrulanmış alan adı)
 * EMAIL_REPLY_TO        Yanıtların gideceği adres (opsiyonel)
 * EMAIL_LINK_SECRET     Tercih / abonelikten çıkma bağlantılarını imzalayan anahtar (en az 32 karakter)
 * EMAIL_DRY_RUN         `true` ise hiçbir e-posta gönderilmez; satırlar "dry-run" olarak kapatılır
 * EMAIL_ALLOWLIST       Virgülle ayrılmış adres veya `@alan.com` listesi. Doluysa yalnızca bunlara gönderilir
 *                       (staging için). Listede olmayan satırlar `failed: not_in_allowlist` olur.
 * RESEND_WEBHOOK_SECRET Resend webhook imzası (bounce / şikâyet bildirimi için)
 */
export type EmailConfig = {
  apiKey: string | null;
  from: string;
  replyTo: string | null;
  dryRun: boolean;
  allowlist: string[];
  baseUrl: string;
  linkSecret: string | null;
};

export function getEmailConfig(env: NodeJS.ProcessEnv = process.env): EmailConfig {
  const allowlist = (env.EMAIL_ALLOWLIST ?? '')
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  const linkSecret = (env.EMAIL_LINK_SECRET ?? '').trim();
  return {
    apiKey: env.RESEND_API_KEY?.trim() || null,
    from: env.EMAIL_FROM?.trim() || `${APP_NAME} <onboarding@resend.dev>`,
    replyTo: env.EMAIL_REPLY_TO?.trim() || null,
    dryRun: env.EMAIL_DRY_RUN === 'true',
    allowlist,
    baseUrl: getAppBaseUrl() || 'http://localhost:3000',
    linkSecret: linkSecret.length >= 32 ? linkSecret : null,
  };
}

/** Allowlist boşsa herkes; doluysa tam adres veya `@alan` eşleşmesi gerekir. */
export function isAllowedRecipient(email: string, allowlist: string[]): boolean {
  if (allowlist.length === 0) return true;
  const normalized = email.trim().toLowerCase();
  return allowlist.some((entry) =>
    entry.startsWith('@') ? normalized.endsWith(entry) : normalized === entry
  );
}
