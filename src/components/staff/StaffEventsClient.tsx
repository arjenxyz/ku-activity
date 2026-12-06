'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { FiArrowUpRight, FiPlus } from 'react-icons/fi';
import type { EventWithCounts } from '@/lib/data/events-read';

const STATUS_LABELS: Record<string, string> = {
  draft: 'Taslak',
  published: 'Yayında',
  registration_open: 'Kayıt açık',
  registration_closed: 'Kayıt kapalı',
  completed: 'Tamamlandı',
  archived: 'Arşiv',
};

export function StaffEventsClient() {
  const [events, setEvents] = useState<EventWithCounts[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetch('/api/staff/events', { cache: 'no-store' })
      .then(async (response) => {
        const payload = (await response.json().catch(() => null)) as
          | { events?: EventWithCounts[]; error?: string }
          | null;
        if (!response.ok) throw new Error(payload?.error || 'Etkinlikler yüklenemedi');
        if (active) setEvents(payload?.events ?? []);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Etkinlikler yüklenemedi');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-5">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#221C46]">Etkinliklerim</h1>
          <p className="mt-1 text-sm text-slate-500">Sorumlu olduğun etkinlikleri yönet.</p>
        </div>
        <Link
          href="/staff/events/new"
          className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#6E56F8] px-3 text-sm font-semibold text-white hover:bg-[#5842d6]"
        >
          <FiPlus className="h-4 w-4" /> Yeni etkinlik
        </Link>
      </header>

      {error ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      {loading ? <p className="text-sm text-slate-500">Yükleniyor…</p> : null}
      {!loading && !error && events.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center">
          <p className="text-sm font-medium text-[#221C46]">Henüz sorumlu olduğun bir etkinlik yok.</p>
          <p className="mt-1 text-xs text-slate-500">Yeni etkinlik oluşturarak başlayabilirsin.</p>
        </div>
      ) : null}

      <ul className="grid gap-3">
        {events.map((event) => (
          <li key={event.id}>
            <Link
              href={`/staff/events/${event.id}`}
              className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-[#6E56F8]/40"
            >
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-[#221C46]">{event.title}</span>
                <span className="mt-1 block text-xs text-slate-500">
                  {event.location} · Kontenjan {event.capacity}
                </span>
                <span className="mt-2 inline-flex rounded-full bg-[#EFEBFF] px-2.5 py-1 text-[11px] font-medium text-[#5842d6]">
                  {STATUS_LABELS[event.status] ?? event.status}
                </span>
              </span>
              <FiArrowUpRight className="h-5 w-5 shrink-0 text-slate-400" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
