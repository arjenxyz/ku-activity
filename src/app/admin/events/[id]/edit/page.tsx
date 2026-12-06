import { notFound } from 'next/navigation';
import { AdminEventForm } from '@/components/admin/AdminEventForm';
import { getDb } from '@/lib/data/db';
import { getEventByIdOrSlug } from '@/lib/data/events-read';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ id: string }> };

/** Accepts the event UUID or its slug. */
export default async function EditEventPage({ params }: Props) {
  const { id } = await params;
  const event = await getEventByIdOrSlug(await getDb(), decodeURIComponent(id));
  if (!event) notFound();

  return <AdminEventForm mode="edit" eventId={event.id} event={event} />;
}
