import { cookies } from 'next/headers';
import { getSessionIdentity } from '@/lib/auth/get-profile';
import type { AppRole } from '@/lib/auth/roles';
import { DEV_ROLE_COOKIE, developerViewRole, isDeveloperUser } from '@/lib/auth/developer';
import { isDemoEmail } from '@/lib/demo/session';

export type SiteSession = {
  /** Supabase auth uid. */
  userId: string;
  /** Effective role. For a developer this is the chosen view role, not the profile role. */
  role: AppRole;
  name: string;
  email: string | null;
  /**
   * True when DEMO_MODE=true and the signed-in user is one of the configured demo accounts
   * (DEMO_*_EMAIL). Demo accounts are real Supabase users in a separate demo project, so they
   * can write; the flag only drives UI such as the demo banner.
   */
  demo: boolean;
  /** Set only for a confirmed Supabase user listed in DEVELOPER_EMAILS (never for demo accounts). */
  developer?: true;
  /** The role stored in the profile, present when `developer` is set. */
  profileRole?: AppRole;
};

export async function getSiteSession(): Promise<SiteSession | null> {
  const jar = await cookies();

  try {
    const identity = await getSessionIdentity();
    if (!identity) return null;
    const { profile, authUser } = identity;
    const base: SiteSession = {
      userId: profile.id,
      role: profile.role,
      name: profile.full_name?.trim() || profile.email || 'Kullanıcı',
      email: profile.email ?? null,
      demo: isDemoEmail(authUser.email),
    };
    if (!base.demo && authUser.id === profile.id && isDeveloperUser(authUser)) {
      return {
        ...base,
        role: developerViewRole(jar.get(DEV_ROLE_COOKIE)?.value),
        developer: true,
        profileRole: profile.role,
      };
    }
    return base;
  } catch {
    return null;
  }
}
