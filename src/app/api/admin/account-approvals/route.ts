import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/require-role';
import { isApprovalQrCode, normalizeApprovalQrCode } from '@/lib/qr/qr-service';
import { createClient } from '@/utils/supabase/server';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

export async function POST(request: Request) {
  const auth = await requireRole(['admin']);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as { code?: unknown } | null;
  const code = typeof body?.code === 'string' ? normalizeApprovalQrCode(body.code) : '';
  if (!isApprovalQrCode(code)) {
    return NextResponse.json({ error: 'Geçerli bir hesap onay kodu veya QR okut.' }, { status: 400, headers: NO_STORE });
  }

  const codeHash = createHash('sha256').update(code, 'utf8').digest('hex');
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc('admin_approve_account_by_code', {
      p_code_hash: codeHash,
    });
    if (error) {
      if (error.code === 'P0001') {
        return NextResponse.json(
          { error: 'Kod geçersiz, süresi dolmuş veya daha önce kullanılmış.' },
          { status: 400, headers: NO_STORE },
        );
      }
      return NextResponse.json({ error: 'Hesap onaylanamadı.' }, { status: 500, headers: NO_STORE });
    }

    return NextResponse.json({ ok: true, account: data }, { headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: 'Hesap onaylanamadı.' }, { status: 500, headers: NO_STORE });
  }
}
