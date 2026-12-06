import { notFound } from 'next/navigation';
import { HomeHeader } from '@/components/home/HomeHeader';
import { StudentEventDetail } from '@/components/events/StudentEventDetail';
import { getSiteSession } from '@/lib/auth/get-site-session';
import { getDb } from '@/lib/data/db';
import { isLegacyDemo } from '@/lib/data/errors';
import { getEventByIdOrSlug } from '@/lib/data/events-read';
import {
  getStudentProfile,
  isPublicEventStatus,
  isRegistrationOpenFor,
  listMyRegistrations,
} from '@/lib/data/registrations';

type Props = { params: Promise<{ id: string }> };

export const dynamic = 'force-dynamic';

export default async function EventDetailPage({ params }: Props) {
  const { id } = await params;
  const db = await getDb();
  const event = await getEventByIdOrSlug(db, decodeURIComponent(id));
  if (!event || !isPublicEventStatus(event)) notFound();

  const session = await getSiteSession();
  const isStudent = session?.role === 'student';
  const realStudent = isStudent && !isLegacyDemo(session);

  const [mine, profile] = realStudent
    ? await Promise.all([
        listMyRegistrations(db, session.userId).then(
          (rows) => rows.find((row) => row.eventId === event.id && row.status !== 'cancelled') ?? null
        ),
        getStudentProfile(db, session.userId),
      ])
    : [null, null];

  return (
    <div className="min-h-[100dvh] bz-canvas px-4 pb-12 pt-[calc(var(--home-chrome-h,4.5rem)+2rem)] text-ink sm:px-8">
      <HomeHeader />
      <StudentEventDetail
        event={event}
        seatsLeft={event.seatsLeft}
        registrationOpen={isRegistrationOpenFor(event)}
        mine={mine}
        ownerName={profile?.fullName || session?.name || 'Katılımcı'}
        isStudent={isStudent}
        studentNo={profile?.studentNo ?? null}
      />
    </div>
  );
}
