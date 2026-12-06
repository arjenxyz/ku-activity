import { isAppRole, type AppRole } from '@/lib/auth/roles';

/**
 * Geliştirici erişimi (yalnızca sunucu tarafında karar verilir).
 *
 * DEVELOPER_EMAILS  Virgülle ayrılmış e-posta adresleri. Boşsa özellik tamamen kapalıdır.
 *
 * Eşleşme, Supabase Auth'un doğruladığı oturum kullanıcısının e-postasıyla yapılır
 * (`auth.getUser()`), profil tablosundaki düzenlenebilir `email` alanıyla değil, ve yalnızca
 * e-posta onaylanmışsa geçerlidir. Demo çerezi bu yola hiç girmez.
 *
 * Geliştirici, `bz_dev_role` çereziyle panelleri hangi rolle göreceğini seçer (varsayılan admin).
 * Çerez imzasızdır çünkü yalnızca geliştirici olduğu sunucuda doğrulanan kullanıcı için okunur
 * ve seçilebilecek her rol zaten geliştiriciye açıktır; başka kullanıcılar için yok sayılır.
 */
export const DEV_ROLE_COOKIE = 'bz_dev_role';

export type AuthUserLike = {
  email?: string | null;
  email_confirmed_at?: string | null;
} | null | undefined;

export function parseDeveloperEmails(env: NodeJS.ProcessEnv = process.env): string[] {
  return (env.DEVELOPER_EMAILS ?? '')
    .split(',')
    .map((item) => item.trim().toLowerCase())
    // Yalnızca tam adresler; `@alan.com` gibi joker girişler kabul edilmez.
    .filter((item) => /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(item));
}

export function isDeveloperUser(user: AuthUserLike, env: NodeJS.ProcessEnv = process.env): boolean {
  if (!user) return false;
  const email = user.email?.trim().toLowerCase();
  if (!email || !user.email_confirmed_at) return false;
  const list = parseDeveloperEmails(env);
  if (list.length === 0) return false;
  return list.includes(email);
}

/** Geliştiricinin seçtiği görünüm rolü; geçersiz veya boşsa admin. */
export function developerViewRole(cookieValue: string | null | undefined): AppRole {
  return isAppRole(cookieValue) ? cookieValue : 'admin';
}

export function devRoleCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
    secure: process.env.NODE_ENV === 'production',
  };
}
