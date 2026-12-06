import { NextResponse } from 'next/server';
import { getSiteSession, type SiteSession } from '@/lib/auth/get-site-session';
import type { AppRole } from '@/lib/auth/roles';

export type RequireRoleResult =
  | { ok: true; user: SiteSession }
  | { ok: false; response: NextResponse };

const NO_STORE = { 'Cache-Control': 'no-store' };

/**
 * Shared API guard. 401 `{ error: 'UNAUTHORIZED' }` without a session,
 * 403 `{ error: 'FORBIDDEN' }` for a role outside `roles`.
 */
export async function requireRole(roles: AppRole[]): Promise<RequireRoleResult> {
  const user = await getSiteSession();
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401, headers: NO_STORE }),
    };
  }
  if (!roles.includes(user.role)) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'FORBIDDEN' }, { status: 403, headers: NO_STORE }),
    };
  }
  return { ok: true, user };
}

export const ALL_ROLES: AppRole[] = ['admin', 'staff', 'student'];
