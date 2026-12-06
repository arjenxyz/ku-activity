import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/require-role';
import { dataErrorResponse } from '@/lib/data/errors';
import { getDb, isUuid } from '@/lib/data/db';

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Context) {
  const auth = await requireRole(['staff']);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as
    | { claimId?: unknown; approve?: unknown; note?: unknown; disclaimerAck?: unknown }
    | null;
  const claimId = typeof body?.claimId === 'string' ? body.claimId : '';
  if (!isUuid(claimId) || typeof body?.approve !== 'boolean') {
    return NextResponse.json({ error: 'Geçersiz istek' }, { status: 400 });
  }

  try {
    const { id } = await params;
    const db = await getDb();
    const { data: event, error: eventError } = await db
      .from('events')
      .select('id')
      .eq('id', id)
      .maybeSingle();
    if (eventError) throw eventError;
    if (!event) return NextResponse.json({ error: 'Etkinlik bulunamadı' }, { status: 404 });

    const { data, error } = await db.rpc('review_payment_claim', {
      p_claim_id: claimId,
      p_approve: body.approve,
      p_note: typeof body.note === 'string' ? body.note : '',
      p_disclaimer_ack: body.disclaimerAck === true,
    });
    if (error) throw error;
    return NextResponse.json({ claim: data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return dataErrorResponse(error, 'Ödeme talebi işlenemedi');
  }
}
