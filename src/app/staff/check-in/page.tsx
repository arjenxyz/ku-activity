import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { FiArrowLeft } from 'react-icons/fi';
import { StaffCheckInClient } from '@/components/checkin/StaffCheckInClient';

type Props = { searchParams: Promise<{ eventId?: string }> };

export default async function StaffCheckInPage({ searchParams }: Props) {
  const { eventId } = await searchParams;
  if (!eventId?.trim()) redirect('/staff');

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Link
          href={`/staff/events/${eventId}`}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#221C46]"
          aria-label="Çalışma alanına dön"
        >
          <FiArrowLeft className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="text-lg font-semibold text-[#221C46]">Check-in</h1>
          <p className="text-xs text-slate-500">Bu etkinlik için QR yoklama.</p>
        </div>
      </div>
      <Suspense fallback={<p className="text-sm text-slate-500">Yükleniyor…</p>}>
        <StaffCheckInClient staffOnlyAssigned lockedEventId={eventId.trim()} />
      </Suspense>
    </div>
  );
}
