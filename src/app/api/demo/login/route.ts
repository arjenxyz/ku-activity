import { NextResponse } from 'next/server';
import { isAppRole } from '@/lib/auth/roles';
import { createClient } from '@/utils/supabase/server';
import { demoCredentials, isDemoModeEnabled } from '@/lib/demo/session';
import { logServerError } from '@/lib/safe-api-error';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };
const FAILED = 'Demo girişi başarısız';

/**
 * DEMO_MODE=true iken seçilen rolün gerçek demo hesabıyla sunucu tarafında oturum açar.
 * Şifreler yalnızca sunucu ortamında; SSR istemcisi Supabase oturum çerezlerini yazar.
 */
export async function POST(request: Request) {
  if (!isDemoModeEnabled()) {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404, headers: NO_STORE });
  }

  const body = (await request.json().catch(() => null)) as { role?: unknown } | null;
  const role = body?.role;
  if (!isAppRole(role)) {
    return NextResponse.json({ error: 'Geçersiz demo rolü' }, { status: 400, headers: NO_STORE });
  }

  const credentials = demoCredentials(role);
  if (!credentials) {
    // Hangi değişkenin eksik olduğu yanıtta söylenmez.
    logServerError('demo:login', 'demo account is not configured');
    return NextResponse.json({ error: FAILED }, { status: 500, headers: NO_STORE });
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword(credentials);
    if (error || !data.user) {
      logServerError('demo:login', { code: (error as { code?: string } | null)?.code ?? null });
      return NextResponse.json({ error: FAILED }, { status: 500, headers: NO_STORE });
    }
    const { data: profile } = await supabase
      .from('profiles')
      .select('role, full_name, is_active')
      .eq('id', data.user.id)
      .maybeSingle();
    if (!profile?.is_active || !isAppRole(profile.role)) {
      await supabase.auth.signOut();
      logServerError('demo:login', 'demo profile missing or inactive');
      return NextResponse.json({ error: FAILED }, { status: 500, headers: NO_STORE });
    }
    return NextResponse.json({ role: profile.role, name: profile.full_name ?? '' }, { headers: NO_STORE });
  } catch (err) {
    logServerError('demo:login', err instanceof Error ? err.message : 'unknown');
    return NextResponse.json({ error: FAILED }, { status: 500, headers: NO_STORE });
  }
}
