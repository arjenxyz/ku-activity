import { NextResponse } from 'next/server';
import { isAppRole } from '@/lib/auth/roles';
import { DEMO_COOKIE, demoCookieOptions, isDemoModeEnabled, signDemoCookie } from '@/lib/auth/demo-cookie';
import { findDemoAccountByRole } from '@/lib/demo/accounts';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  if (!isDemoModeEnabled()) {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  }

  const body = (await request.json().catch(() => null)) as { role?: unknown } | null;
  const role = body?.role;
  if (!isAppRole(role)) {
    return NextResponse.json({ error: 'Geçersiz demo rolü' }, { status: 400 });
  }
  const account = findDemoAccountByRole(role);
  const value = await signDemoCookie(role);
  if (!account || !value) {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  }

  const response = NextResponse.json({ role: account.role, name: account.fullName });
  response.headers.set('Cache-Control', 'no-store');
  response.cookies.set(DEMO_COOKIE, value, demoCookieOptions());
  return response;
}
