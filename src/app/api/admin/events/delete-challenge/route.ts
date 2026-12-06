import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/require-role';
import { getCatalogEvent } from '@/lib/events/catalog-store';
import { issueDeleteChallenge } from '@/lib/events/delete-challenge';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const auth = await requireRole(['admin']);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as { id?: string } | null;
  const id = body?.id?.trim();
  if (!id) {
    return NextResponse.json({ error: 'id gerekli' }, { status: 400 });
  }
  if (!getCatalogEvent(id)) {
    return NextResponse.json({ error: 'Etkinlik bulunamadı' }, { status: 404 });
  }

  return NextResponse.json({ code: issueDeleteChallenge(id), eventId: id });
}
