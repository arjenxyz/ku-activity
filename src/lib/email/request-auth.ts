import 'server-only';
import { getSiteSession } from '@/lib/auth/get-site-session';
import { getEmailConfig } from './config';
import { verifyPreferencesToken } from './links';

/**
 * Tercih API'leri için kimlik: e-postadaki imzalı jeton (`t`) veya oturum açmış gerçek kullanıcı.
 * Demo oturumlarının Supabase profili yoktur, bu yüzden kabul edilmez.
 */
export async function resolvePreferencesProfile(token: string | null): Promise<string | null> {
  if (token) {
    return verifyPreferencesToken(token, getEmailConfig().linkSecret);
  }
  const session = await getSiteSession();
  if (!session || session.demo) return null;
  return session.userId;
}
