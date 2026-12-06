import { NextResponse } from 'next/server';
import { getDb } from '@/lib/data/db';
import { dataErrorResponse } from '@/lib/data/errors';
import { getEventByIdOrSlug } from '@/lib/data/events-read';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ id: string }> };

/** One event by UUID or slug (RLS decides visibility). */
export async function GET(_request: Request, { params }: Params) {
  const { id } = await params;
  try {
    const db = await getDb();
    const event = await getEventByIdOrSlug(db, id);
    if (!event) {
      return NextResponse.json({ error: 'Etkinlik bulunamadı' }, { status: 404 });
    }
    return NextResponse.json({ event }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return dataErrorResponse(error, 'Etkinlik yüklenemedi');
  }
}
