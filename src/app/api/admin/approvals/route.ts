import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/require-role';
import { createAdminClient } from '@/utils/supabase/admin';
import { isApprovalQrCode } from '@/lib/qr/qr-service';
import { logServerError } from '@/lib/safe-api-error';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

export async function GET() {
  const auth = await requireRole(['admin']);
  if (!auth.ok) return auth.response;

  try {
    const admin = createAdminClient();
    const { count, error } = await admin
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('registration_status', 'pending');
    if (error) {
      logServerError('admin:approvals:list', { code: error.code });
      return NextResponse.json({ error: 'APPROVALS_UNAVAILABLE' }, { status: 500, headers: NO_STORE });
    }
    return NextResponse.json({ pendingCount: count ?? 0 }, { headers: NO_STORE });
  } catch (error) {
    logServerError('admin:approvals:list', error instanceof Error ? error.message : 'unknown');
    return NextResponse.json({ error: 'APPROVALS_UNAVAILABLE' }, { status: 500, headers: NO_STORE });
  }
}

export async function POST(request: Request) {
  const auth = await requireRole(['admin']);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as { code?: unknown; role?: unknown } | null;
  const code = typeof body?.code === 'string' ? body.code.trim().toUpperCase() : '';
  const role = body?.role === 'staff' ? 'staff' : body?.role === 'student' ? 'student' : null;
  if (!isApprovalQrCode(code)) {
    return NextResponse.json({ error: 'INVALID_APPROVAL_CODE' }, { status: 400, headers: NO_STORE });
  }
  if (!role) {
    return NextResponse.json({ error: 'INVALID_ROLE' }, { status: 400, headers: NO_STORE });
  }

  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc('approve_pending_registration', {
      p_code: code,
      p_actor_id: auth.user.userId,
      p_role: role,
    });
    if (error) {
      if (error.message.includes('INVALID_APPROVAL_CODE')) {
        return NextResponse.json({ error: 'INVALID_APPROVAL_CODE' }, { status: 404, headers: NO_STORE });
      }
      logServerError('admin:approvals:approve', { code: error.code });
      return NextResponse.json({ error: 'APPROVAL_FAILED' }, { status: 500, headers: NO_STORE });
    }
    return NextResponse.json({ approved: true, profile: data }, { headers: NO_STORE });
  } catch (error) {
    logServerError('admin:approvals:approve', error instanceof Error ? error.message : 'unknown');
    return NextResponse.json({ error: 'APPROVAL_FAILED' }, { status: 500, headers: NO_STORE });
  }
}
