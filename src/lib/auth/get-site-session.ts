import { cookies } from 'next/headers';
import { getSessionIdentity } from '@/lib/auth/get-profile';
import type { AppRole } from '@/lib/auth/roles';
import { DEV_ROLE_COOKIE, developerViewRole, isDeveloperUser } from '@/lib/auth/developer';
import { isDemoEmail } from '@/lib/demo/session';
import { assuranceLevel, isAal2, roleRequiresMfa } from '@/lib/auth/mfa';
import { createClient } from '@/utils/supabase/server';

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
    const developerCandidate = !base.demo && authUser.id === profile.id && isDeveloperUser(authUser);
    const mfaNeeded = developerCandidate || roleRequiresMfa(profile.role, base.demo);
    const aal2 = mfaNeeded ? isAal2(await assuranceLevel(await createClient())) : false;
    // Admin at AAL1: no session until the TOTP code is entered (/login shows the step).
    if (roleRequiresMfa(profile.role, base.demo) && !aal2) return null;
    // Developer at AAL1: plain profile role, no developer view.
    if (developerCandidate && aal2) {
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
