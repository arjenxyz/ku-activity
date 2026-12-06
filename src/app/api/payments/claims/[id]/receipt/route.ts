import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/require-role';
import { getDb, isUuid } from '@/lib/data/db';
import { dataErrorResponse } from '@/lib/data/errors';
import { RECEIPT_BUCKET, RECEIPT_SIGNED_URL_SECONDS } from '@/lib/payments/receipt-pipeline';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

type Params = { params: Promise<{ id: string }> };

function noStore<T extends NextResponse>(response: T): T {
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

/**
 * Short-lived (60 s) link to a claim's receipt. RLS on payment_claims and on the bucket lets only the
 * submitter or an admin read it; staff never see receipts. The URL is never logged.
 */
export async function GET(_request: Request, { params }: Params) {
  const auth = await requireRole(['admin', 'student']);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: 'Geçersiz istek' }, { status: 400, headers: NO_STORE });
  }

  try {
    const db = await getDb();
    const { data: claim, error } = await db
      .from('payment_claims')
      .select('id, receipt_path')
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    if (!claim?.receipt_path) {
      return NextResponse.json({ error: 'Dekont bulunamadı' }, { status: 404, headers: NO_STORE });
    }

    const { data: signed, error: signError } = await db.storage
      .from(RECEIPT_BUCKET)
      .createSignedUrl(claim.receipt_path, RECEIPT_SIGNED_URL_SECONDS);
    if (signError || !signed?.signedUrl) {
      const status = String((signError as { statusCode?: unknown } | null)?.statusCode ?? '');
      if (status === '400' || status === '404') {
        return NextResponse.json({ error: 'Dekont bulunamadı' }, { status: 404, headers: NO_STORE });
      }
      return noStore(dataErrorResponse(signError ?? new Error('no signed url'), 'Dekont açılamadı'));
    }

    return NextResponse.json({ url: signed.signedUrl }, { headers: NO_STORE });
  } catch (error) {
    return noStore(dataErrorResponse(error, 'Dekont açılamadı'));
  }
}
