import { NextResponse } from 'next/server';
import { getSiteSession } from '@/lib/auth/get-site-session';
import { DEV_ROLE_COOKIE, devRoleCookieOptions } from '@/lib/auth/developer';
import { homePathForRole, isAppRole } from '@/lib/auth/roles';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

/**
 * Geliştirici: POST /api/dev/view { role: 'admin' | 'staff' | 'student' }
 * Panelleri hangi rolle göreceğini seçer. Yalnızca sunucunun geliştirici olarak tanıdığı
 * (DEVELOPER_EMAILS + onaylı Supabase e-postası) oturumlar için çalışır; diğer herkese 404.
 */
export async function POST(request: Request) {
  const session = await getSiteSession();
  if (!session || session.demo || !session.developer) {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404, headers: NO_STORE });
  }
  const body = (await request.json().catch(() => null)) as { role?: unknown } | null;
  const role = body?.role;
  if (!isAppRole(role)) {
    return NextResponse.json({ error: 'INVALID_ROLE' }, { status: 400, headers: NO_STORE });
  }
  const response = NextResponse.json({ role, home: homePathForRole(role) }, { headers: NO_STORE });
  response.cookies.set(DEV_ROLE_COOKIE, role, devRoleCookieOptions());
  return response;
}
