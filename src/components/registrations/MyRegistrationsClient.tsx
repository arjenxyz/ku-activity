'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { userErrorMessage } from '@/lib/i18n/error-messages';

type Row = {
  id: string;
  eventId: string;
  eventSlug?: string | null;
  eventTitle: string;
  location: string;
  registrationNo: string;
  status: string;
  statusLabel: string;
  canShowQr: boolean;
  canCancel: boolean;
  registeredAt: string;
  needsPayment?: boolean;
  feeLabel?: string | null;
  paymentStatus?: string | null;
  paymentNote?: string | null;
  paymentDeadlineLabel?: string | null;
};

function eventHref(row: Row) {
  return `/etkinlikler/${encodeURIComponent(row.eventSlug || row.eventId)}`;
}

export function MyRegistrationsClient() {
  const searchParams = useSearchParams();
  const highlight = searchParams.get('highlight');
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function load() {
    const response = await fetch('/api/registrations', { cache: 'no-store' });
    const payload = (await response.json().catch(() => null)) as {
      registrations?: Row[];
      error?: string;
    } | null;
    if (!response.ok) {
      setError(userErrorMessage(payload, 'Kayıtlar yüklenemedi'));
      return;
    }
    setRows(payload?.registrations ?? []);
  }

  useEffect(() => {
    void load();
  }, []);

  async function cancel(id: string) {
    setBusyId(id);
    setError(null);
    try {
      const response = await fetch(`/api/registrations/${id}`, { method: 'DELETE' });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        setError(userErrorMessage(payload, 'İptal başarısız'));
        return;
      }
      await load();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-3">
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      {rows.length === 0 ? (
        <p className="rounded-[1.75rem] border border-grape-100/70 bg-white/70 px-5 py-6 text-center text-sm text-slate-600">
          Henüz kaydın yok.{' '}
          <Link href="/etkinlikler" className="font-medium text-[#0B7F61] hover:underline">
            Etkinliklere bak
          </Link>
        </p>
      ) : null}
      {rows.map((row) => (
        <article
          key={row.id}
          className={`rounded-2xl border bg-white/70 px-5 py-4 ${
            highlight === row.id ? 'border-[#0B7F61]' : 'border-slate-200/80'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-semibold text-ink">{row.eventTitle}</p>
              <p className="mt-1 text-sm text-slate-500">{row.registrationNo}</p>
            </div>
            <span
              className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
                row.needsPayment
                  ? row.paymentStatus === 'claimed'
                    ? 'bg-amber-100 text-amber-800'
                    : row.paymentStatus === 'rejected'
                      ? 'bg-red-100 text-red-700'
                      : 'bg-[#FFF1E0] text-[#C45F00]'
                  : 'bg-[#D5F3E7] text-[#0B7F61]'
              }`}
            >
              {row.statusLabel}
            </span>
          </div>
          <p className="mt-3 text-sm text-slate-600">{row.location}</p>
          {row.needsPayment && row.paymentDeadlineLabel ? (
            <p className="mt-2 rounded-xl bg-sun-100 px-3 py-2 text-xs font-medium text-ink">
              Ödemeni {row.paymentDeadlineLabel} saatine kadar yapmazsan kaydın otomatik iptal edilir.
            </p>
          ) : null}
          {row.needsPayment && row.paymentStatus === 'rejected' && row.paymentNote ? (
            <p className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">
              Red nedeni: {row.paymentNote}
            </p>
          ) : null}
          <div className="mt-4 flex flex-wrap gap-2">
            {row.needsPayment ? (
              <Link
                href={eventHref(row)}
                className={`inline-flex items-center gap-1.5 rounded-2xl px-3 py-2 text-sm font-medium text-white ${
                  row.paymentStatus === 'claimed'
                    ? 'bg-amber-500'
                    : row.paymentStatus === 'rejected'
                      ? 'bg-red-600'
                      : 'bg-[#E8770A]'
                }`}
              >
                {row.paymentStatus === 'claimed'
                  ? 'İnceleniyor…'
                  : row.paymentStatus === 'rejected'
                    ? 'Ödeme reddedildi'
                    : `Ücreti öde${row.feeLabel ? ` · ${row.feeLabel}` : ''}`}
              </Link>
            ) : null}
            {row.canShowQr ? (
              <Link
                href={eventHref(row)}
                className="rounded-2xl bg-[#0D1412] px-3 py-2 text-sm font-medium text-white"
              >
                Geçiş kartı
              </Link>
            ) : null}
            <Link
              href={eventHref(row)}
              className="rounded-[1.75rem] border border-grape-100/70 bg-white px-3 py-2 text-sm font-medium text-ink"
            >
              Etkinlik
            </Link>
            {row.canCancel ? (
              <button
                type="button"
                disabled={busyId === row.id}
                onClick={() => void cancel(row.id)}
                className="rounded-2xl border border-red-200 bg-white px-3 py-2 text-sm font-medium text-red-700"
              >
                {busyId === row.id ? 'İptal…' : 'İptal et'}
              </button>
            ) : null}
          </div>
        </article>
      ))}
    </div>
  );
}
