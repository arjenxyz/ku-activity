import { notFound } from 'next/navigation';
import { AdminEventForm } from '@/components/admin/AdminEventForm';
import { requireRole } from '@/lib/auth/require-role';
import { getDb } from '@/lib/data/db';
import { getEventByIdOrSlug } from '@/lib/data/events-read';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ id: string }> };

export default async function EditStaffEventPage({ params }: Props) {
  const auth = await requireRole(['staff']);
  if (!auth.ok) notFound();

  const { id } = await params;
  const db = await getDb();
  const event = await getEventByIdOrSlug(db, decodeURIComponent(id));
  if (!event) notFound();
  const { data: owner, error } = await db.from('events').select('created_by').eq('id', event.id).maybeSingle();
  if (error) throw error;
  if (owner?.created_by !== auth.user.userId) notFound();

  return (
    <AdminEventForm
      mode="edit"
      eventId={event.id}
      event={event}
      endpointPath="/api/staff/events"
      returnPath={`/staff/events/${event.id}`}
    />
  );
}
