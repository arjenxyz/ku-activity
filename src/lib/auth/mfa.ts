import type { AppRole } from '@/lib/auth/roles';

/**
 * İki adımlı doğrulama (Supabase TOTP MFA, ücretsiz).
 *
 * Admin rolü ve DEVELOPER_EMAILS geliştirici yetkisi yalnızca AAL2 oturumda geçerlidir.
 * Demo hesapları (ayrı demo projesi) muaftır. Öğrenci ve görevli isteğe bağlı kaydolabilir;
 * kayıtlı bir faktörü olan herkes girişte kod girer (Supabase `nextLevel: 'aal2'`).
 *
 * Kontrol, oturum JWT'sindeki `aal` alanını okur; ağ isteği yapmaz (middleware'de de çalışır).
 */
type MfaCapableClient = {
  auth: {
    mfa?: {
      getAuthenticatorAssuranceLevel: () => Promise<{
        data: { currentLevel: string | null; nextLevel: string | null } | null;
        error: unknown;
      }>;
    };
  };
};

export type AssuranceLevel = { current: string | null; next: string | null };

/** Oturumun AAL düzeyi; okunamazsa `{ current: null }` (yani AAL2 sayılmaz). */
export async function assuranceLevel(client: MfaCapableClient): Promise<AssuranceLevel> {
  try {
    const result = await client.auth.mfa?.getAuthenticatorAssuranceLevel();
    if (!result || result.error || !result.data) return { current: null, next: null };
    return { current: result.data.currentLevel, next: result.data.nextLevel };
  } catch {
    return { current: null, next: null };
  }
}

export function isAal2(level: AssuranceLevel): boolean {
  return level.current === 'aal2';
}

/** Bu profil rolü için AAL2 zorunlu mu (demo hesapları hariç)? */
export function roleRequiresMfa(role: AppRole, isDemoAccount: boolean): boolean {
  return !isDemoAccount && role === 'admin';
}

export type MfaStep = 'none' | 'verify' | 'enroll';

/**
 * Girişten sonra istemcinin göstermesi gereken adım.
 * - `verify`: doğrulanmış bir faktör var, oturum henüz AAL1.
 * - `enroll`: admin, ama faktör yok (ilk girişte kurulum zorunlu).
 */
export function mfaStepFor(role: AppRole | null, level: AssuranceLevel): MfaStep {
  if (level.current === 'aal2') return 'none';
  if (level.next === 'aal2') return 'verify';
  if (role === 'admin') return 'enroll';
  return 'none';
}
