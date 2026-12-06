import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/require-role';
import { dataErrorResponse } from '@/lib/data/errors';
import { getDb } from '@/lib/data/db';
import { getEventByIdOrSlug } from '@/lib/data/events-read';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Context) {
  const auth = await requireRole(['staff']);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;
    const db = await getDb();
    const event = await getEventByIdOrSlug(db, decodeURIComponent(id));
    if (!event) return NextResponse.json({ error: 'Etkinlik bulunamadı' }, { status: 404 });

    const { data: eventAccess, error: eventAccessError } = await db
      .from('events')
      .select('created_by')
      .eq('id', event.id)
      .maybeSingle();
    if (eventAccessError) throw eventAccessError;

    const [{ data: participants, error: participantsError }, { data: claims, error: claimsError }] =
      await Promise.all([
        db.rpc('event_participants_staff', { p_event_id: event.id }),
        db.rpc('list_staff_payment_claims', { p_event_id: event.id }),
      ]);
    if (participantsError) throw participantsError;
    if (claimsError) throw claimsError;

    const claimsWithUrls = await Promise.all(
      (claims ?? []).map(async (claim) => {
        const { data, error } = await db.storage
          .from('receipts')
          .createSignedUrl(claim.receipt_path, 60 * 5);
        if (error) throw error;
        return { ...claim, receiptUrl: data.signedUrl };
      })
    );

    const canManageTeam = eventAccess?.created_by === auth.user.userId;
    let team: Awaited<ReturnType<typeof loadTeam>> | null = null;
    if (canManageTeam) team = await loadTeam(db, event.id);

    return NextResponse.json(
      { event, participants: participants ?? [], claims: claimsWithUrls, canManageTeam, team },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return dataErrorResponse(error, 'Etkinlik alanı yüklenemedi');
  }
}

async function loadTeam(db: Awaited<ReturnType<typeof getDb>>, eventId: string) {
  const [{ data: assigned, error: assignedError }, { data: assignable, error: assignableError }] =
    await Promise.all([
      db.rpc('list_event_staff', { p_event_id: eventId }),
      db.rpc('list_assignable_event_staff', { p_event_id: eventId }),
    ]);
  if (assignedError) throw assignedError;
  if (assignableError) throw assignableError;
  return { assigned: assigned ?? [], assignable: assignable ?? [] };
}
