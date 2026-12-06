import { cookies } from 'next/headers';
import { getSessionProfile } from '@/lib/auth/get-profile';
import type { AppRole } from '@/lib/auth/roles';
import { DEMO_COOKIE, verifyDemoCookie } from '@/lib/auth/demo-cookie';
import { demoUserId, findDemoAccountByRole } from '@/lib/demo/accounts';

export type SiteSession = {
  /** Supabase auth uid, or `demo-<role>` for demo sessions. */
  userId: string;
  role: AppRole;
  name: string;
  email: string | null;
  demo: boolean;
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
    const profile = await getSessionProfile();
    if (!profile) return null;
    return {
      userId: profile.id,
      role: profile.role,
      name: profile.full_name?.trim() || profile.email || 'Kullanıcı',
      email: profile.email ?? null,
      demo: false,
    };
  } catch {
    return null;
  }
}
