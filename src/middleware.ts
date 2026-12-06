import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { updateSession, getSupabaseMiddlewareClient } from '@/utils/supabase/middleware';
import { homePathForRole, isAppRole, type AppRole } from '@/lib/auth/roles';
import { DEV_ROLE_COOKIE, developerViewRole, isDeveloperUser } from '@/lib/auth/developer';
import { assuranceLevel, isAal2, roleRequiresMfa } from '@/lib/auth/mfa';
import { isDemoEmail } from '@/lib/demo/session';

const PUBLIC_PREFIXES = [
  '/login',
  '/auth',
  '/gizlilik',
  '/kvkk',
  '/kullanim-sartlari',
  '/forum',
  '/etkinlikler',
  '/ekip',
  '/sponsorlar',
  '/eposta-tercihleri',
  '/api/public',
  '/api/sponsors',
  '/api/session',
  '/api/demo',
  '/api/notifications',
  '/api/webhooks',
  '/api/qr',
];

function isPublicPath(pathname: string) {
  if (pathname === '/') return true;
  return PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

async function getRole(request: NextRequest): Promise<AppRole | 'pending' | null> {
  const supabase = await getSupabaseMiddlewareClient(request);
  if (!supabase) return null;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from('profiles')
    .select('role, is_active, registration_status')
    .eq('id', user.id)
    .maybeSingle();
  if (data?.registration_status === 'pending') return 'pending';
  if (!data?.is_active || !isAppRole(data.role)) return null;
  // Must match getSiteSession(): admin role and developer view need an AAL2 (TOTP) session.
  const demo = isDemoEmail(user.email);
  const developer = !demo && isDeveloperUser(user);
  if (developer || roleRequiresMfa(data.role, demo)) {
    const aal2 = isAal2(await assuranceLevel(supabase));
    if (developer && aal2) return developerViewRole(request.cookies.get(DEV_ROLE_COOKIE)?.value);
    if (roleRequiresMfa(data.role, demo) && !aal2) return null;
  }
  return data.role;
}

function studentLegacyRedirect(pathname: string, request: NextRequest) {
  if (pathname.startsWith('/student/registrations')) {
    return NextResponse.redirect(new URL('/kayitlarim', request.url));
  }
  if (pathname.startsWith('/student/qr')) {
    return NextResponse.redirect(new URL('/qr', request.url));
  }
  return NextResponse.redirect(new URL('/etkinlikler', request.url));
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const response = await updateSession(request);

  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/icons') ||
    pathname.startsWith('/api/cron') ||
    pathname.startsWith('/api/pwa-icon') ||
    pathname.startsWith('/api/twa') ||
    pathname.includes('.')
  ) {
    return response;
  }

  // Old student panel routes → public site surfaces
  if (pathname.startsWith('/student')) {
    return studentLegacyRedirect(pathname, request);
  }

  const role = await getRole(request);
  const isAuthed = Boolean(role && role !== 'pending');

  if (pathname === '/kayit-onay-bekleniyor') {
    if (role === 'pending') return response;
    if (role) return NextResponse.redirect(new URL(homePathForRole(role), request.url));
    return NextResponse.redirect(new URL('/login', request.url));
  }

  if (role === 'pending') {
    if (pathname === '/login') {
      return NextResponse.redirect(new URL('/kayit-onay-bekleniyor', request.url));
    }
    if (pathname.startsWith('/api/') && !isPublicPath(pathname)) {
      return NextResponse.json({ error: 'PENDING_APPROVAL' }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
    }
    if (isPublicPath(pathname)) return response;
    return NextResponse.redirect(new URL('/kayit-onay-bekleniyor', request.url));
  }

  if (pathname === '/login') {
    if (isAuthed && role) {
      return NextResponse.redirect(new URL(homePathForRole(role), request.url));
    }
    return response;
  }

  if (isPublicPath(pathname)) {
    return response;
  }

  if (pathname.startsWith('/admin')) {
    if (!isAuthed) {
      return NextResponse.redirect(new URL('/login', request.url));
    }
    if (role !== 'admin') {
      return NextResponse.redirect(new URL(homePathForRole(role!), request.url));
    }
    return response;
  }

  if (pathname.startsWith('/staff')) {
    if (!isAuthed) {
      return NextResponse.redirect(new URL('/login', request.url));
    }
    if (role !== 'staff' && role !== 'admin') {
      return NextResponse.redirect(new URL(homePathForRole(role!), request.url));
    }
    return response;
  }

  // Student-only surfaces on the public site
  if (
    pathname.startsWith('/kayitlarim') ||
    pathname.startsWith('/qr') ||
    pathname.startsWith('/profil')
  ) {
    if (!isAuthed) {
      return NextResponse.redirect(new URL('/login', request.url));
    }
    if (role !== 'student' && role !== 'admin') {
      return NextResponse.redirect(new URL(homePathForRole(role!), request.url));
    }
    return response;
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
