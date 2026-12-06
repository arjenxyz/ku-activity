import { cookies } from 'next/headers';
import { getSessionIdentity } from '@/lib/auth/get-profile';
import type { AppRole } from '@/lib/auth/roles';
import { DEMO_COOKIE, verifyDemoCookie } from '@/lib/auth/demo-cookie';
import { DEV_ROLE_COOKIE, developerViewRole, isDeveloperUser } from '@/lib/auth/developer';
import { demoUserId, findDemoAccountByRole } from '@/lib/demo/accounts';

export type SiteSession = {
  /** Supabase auth uid, or `demo-<role>` for demo sessions. */
  userId: string;
  /** Effective role. For a developer this is the chosen view role, not the profile role. */
  role: AppRole;
  name: string;
  email: string | null;
  demo: boolean;
  /** Set only for a confirmed Supabase user listed in DEVELOPER_EMAILS (never for demo sessions). */
  developer?: true;
  /** The role stored in the profile, present when `developer` is set. */
  profileRole?: AppRole;
};

export async function getSiteSession(): Promise<SiteSession | null> {
  const jar = await cookies();
  // verifyDemoCookie returns null unless DEMO_MODE=true and the HMAC is valid.
  const demoRole = await verifyDemoCookie(jar.get(DEMO_COOKIE)?.value);
  if (demoRole) {
    const account = findDemoAccountByRole(demoRole);
    return {
      userId: demoUserId(demoRole),
      role: demoRole,
      name: account?.fullName ?? 'Kullanıcı',
      email: account?.email ?? null,
      demo: true,
    };
  }

  try {
    const identity = await getSessionIdentity();
    if (!identity) return null;
    const { profile, authUser } = identity;
    const base: SiteSession = {
      userId: profile.id,
      role: profile.role,
      name: profile.full_name?.trim() || profile.email || 'Kullanıcı',
      email: profile.email ?? null,
      demo: false,
    };
    if (authUser.id === profile.id && isDeveloperUser(authUser)) {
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
