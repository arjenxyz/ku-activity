'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { FiArrowLeft, FiCheckSquare, FiUsers } from 'react-icons/fi';
import type { EventWithCounts } from '@/lib/data/events-read';

type Participant = {
  registration_id: string;
  registration_no: string;
  full_name: string;
  payment_status: string | null;
  amount_due: number | null;
  amount_paid: number | null;
  payment_method: string | null;
  scans_count: number;
};
type Claim = {
  claim_id: string;
  registration_no: string;
  participant_name: string;
  amount_due: number;
  receipt_file_name: string;
  receiptUrl: string;
  code_matched: boolean;
  amount_matched: boolean;
  iban_matched: boolean;
  confidence: string;
  status: string;
  submitted_at: string;
  review_note: string;
};
type StaffMember = { profile_id: string; full_name: string };
type Workspace = {
  event: EventWithCounts;
  participants: Participant[];
  claims: Claim[];
  canManageTeam: boolean;
  team: { assigned: StaffMember[]; assignable: StaffMember[] } | null;
};

const TOOLS = [
  { href: (id: string) => `/staff/check-in?eventId=${encodeURIComponent(id)}`, label: 'Check-in', hint: 'QR ile yoklama', icon: FiCheckSquare },
  { href: (id: string) => `/staff/payments/cash?eventId=${encodeURIComponent(id)}`, label: 'Elden teslim al', hint: 'Nakit QR okut', icon: FiUsers },
  { href: (id: string) => `/staff/payments/custody?eventId=${encodeURIComponent(id)}`, label: 'Kasa / yetkili devir', hint: 'Sorumluluk zinciri', icon: FiUsers },
] as const;

const STATUS_LABELS: Record<string, string> = {
  draft: 'Taslak',
  published: 'Yayında',
  registration_open: 'Kayıt açık',
  registration_closed: 'Kayıt kapalı',
  completed: 'Tamamlandı',
  archived: 'Arşiv',
};

async function responseError(response: Response) {
  const payload = (await response.json().catch(() => null)) as { error?: string } | null;
  return payload?.error || 'İşlem tamamlanamadı';
}

export function StaffEventWorkspace({ eventId }: { eventId: string }) {
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [selectedStaff, setSelectedStaff] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [acknowledged, setAcknowledged] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    const response = await fetch(`/api/staff/events/${encodeURIComponent(eventId)}/workspace`, { cache: 'no-store' });
    if (!response.ok) throw new Error(await responseError(response));
    setWorkspace((await response.json()) as Workspace);
  }, [eventId]);

  useEffect(() => {
    let active = true;
    fetch(`/api/staff/events/${encodeURIComponent(eventId)}/workspace`, { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error(await responseError(response));
        const payload = (await response.json()) as Workspace;
        if (active) setWorkspace(payload);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Etkinlik yüklenemedi');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [eventId]);

  async function runAction(key: string, action: () => Promise<void>) {
    setBusy(key);
    setError('');
    try {
      await action();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'İşlem tamamlanamadı');
    } finally {
      setBusy('');
    }
  }

  async function reviewClaim(claim: Claim, approve: boolean) {
    await runAction(claim.claim_id, async () => {
      const response = await fetch(`/api/staff/events/${encodeURIComponent(eventId)}/claims`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          claimId: claim.claim_id,
          approve,
          note: notes[claim.claim_id] ?? '',
          disclaimerAck: acknowledged[claim.claim_id] === true,
        }),
      });
      if (!response.ok) throw new Error(await responseError(response));
    });
  }

  if (loading) return <p className="text-sm text-slate-500">Etkinlik yükleniyor…</p>;
  if (!workspace) {
    return (
      <div className="space-y-3">
        <p role="alert" className="text-sm text-red-700">{error || 'Etkinlik bulunamadı veya sana atanmamış.'}</p>
        <Link href="/staff" className="text-sm font-medium text-[#6E56F8] hover:underline">Etkinliklere dön</Link>
      </div>
    );
  }

  const { event, participants, claims, canManageTeam, team } = workspace;
  return (
    <div className="space-y-6">
      <header className="flex items-start gap-3">
        <Link href="/staff" className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#221C46]" aria-label="Etkinliklere dön">
          <FiArrowLeft className="h-4 w-4" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold tracking-tight text-[#221C46]">{event.title}</h1>
          <p className="mt-1 text-sm text-slate-500">{event.location} · {STATUS_LABELS[event.status] ?? event.status}</p>
        </div>
        {canManageTeam ? (
          <Link href={`/staff/events/${event.id}/edit`} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-[#221C46]">
            Düzenle
          </Link>
        ) : null}
      </header>

      {error ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-[#221C46]">Etkinlik özeti</h2>
        <p className="mt-2 text-sm text-slate-600">{event.description || 'Açıklama eklenmemiş.'}</p>
        <p className="mt-3 text-xs text-slate-500">{participants.length} katılımcı · {event.capacity} kontenjan · {event.feeAmount.toLocaleString('tr-TR')} ₺ ücret</p>
        {canManageTeam ? (
          <label className="mt-4 block max-w-xs text-xs font-medium text-slate-600">
            Yayın durumu
            <select
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              value={event.status}
              disabled={busy === 'status'}
              onChange={(e) => {
                const status = e.target.value;
                void runAction('status', async () => {
                  const response = await fetch('/api/staff/events', {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ id: event.id, status }),
                  });
                  if (!response.ok) throw new Error(await responseError(response));
                });
              }}
            >
              {Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        ) : null}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-[#221C46]">Katılımcılar ve ödemeler</h2>
        {participants.length === 0 ? <p className="text-sm text-slate-500">Henüz kayıt yok.</p> : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="min-w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500"><tr><th className="p-3">Kayıt</th><th className="p-3">Katılımcı</th><th className="p-3">Ödeme</th><th className="p-3">Yoklama</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {participants.map((person) => (
                  <tr key={person.registration_id}>
                    <td className="p-3 font-medium text-[#221C46]">{person.registration_no}</td>
                    <td className="p-3">{person.full_name}</td>
                    <td className="p-3">{person.payment_status ?? '—'} · {(person.amount_paid ?? 0).toLocaleString('tr-TR')} / {(person.amount_due ?? 0).toLocaleString('tr-TR')} ₺</td>
                    <td className="p-3">{person.scans_count} tarama</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-[#221C46]">Dekont incelemeleri</h2>
        {claims.length === 0 ? <p className="text-sm text-slate-500">İncelenecek dekont yok.</p> : (
          <ul className="space-y-3">
            {claims.map((claim) => (
              <li key={claim.claim_id} className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#221C46]">{claim.participant_name} · {claim.registration_no}</p>
                    <p className="mt-1 text-xs text-slate-500">{claim.amount_due.toLocaleString('tr-TR')} ₺ · {claim.status}</p>
                  </div>
                  <a href={claim.receiptUrl} target="_blank" rel="noreferrer" className="text-sm font-medium text-[#6E56F8] underline">
                    Dekontu aç
                  </a>
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  Kod {claim.code_matched ? '✓' : '✗'} · Tutar {claim.amount_matched ? '✓' : '✗'} · IBAN {claim.iban_matched ? '✓' : '✗'} · OCR {claim.confidence}
                </p>
                {claim.status === 'awaiting_review' ? (
                  <>
                    <textarea
                      className="mt-3 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      placeholder="Ret nedeni (ret için zorunlu)"
                      value={notes[claim.claim_id] ?? ''}
                      onChange={(e) => setNotes((current) => ({ ...current, [claim.claim_id]: e.target.value }))}
                    />
                    <label className="mt-3 flex items-start gap-2 text-xs text-slate-600">
                      <input
                        type="checkbox"
                        checked={acknowledged[claim.claim_id] === true}
                        onChange={(e) => setAcknowledged((current) => ({ ...current, [claim.claim_id]: e.target.checked }))}
                      />
                      Dekontu kontrol ettim ve ödemeyi onaylama sorumluluğunu kabul ediyorum.
                    </label>
                    <div className="mt-3 flex gap-2">
                      <button type="button" disabled={busy === claim.claim_id} onClick={() => void reviewClaim(claim, true)} className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Onayla</button>
                      <button type="button" disabled={busy === claim.claim_id || !(notes[claim.claim_id] ?? '').trim()} onClick={() => void reviewClaim(claim, false)} className="rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Reddet</button>
                    </div>
                  </>
                ) : claim.review_note ? <p className="mt-2 text-xs text-slate-500">Not: {claim.review_note}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      {canManageTeam && team ? (
        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-[#221C46]">Etkinlik ekibi</h2>
          <div className="flex flex-wrap gap-2">
            <select className="min-h-10 rounded-xl border border-slate-200 px-3 text-sm" value={selectedStaff} onChange={(e) => setSelectedStaff(e.target.value)}>
              <option value="">Görevli seç</option>
              {team.assignable.map((person) => <option key={person.profile_id} value={person.profile_id}>{person.full_name}</option>)}
            </select>
            <button
              type="button"
              disabled={!selectedStaff || busy === 'team'}
              onClick={() => void runAction('team', async () => {
                const response = await fetch(`/api/staff/events/${event.id}/team`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ profileId: selectedStaff }),
                });
                if (!response.ok) throw new Error(await responseError(response));
                setSelectedStaff('');
              })}
              className="rounded-xl bg-[#6E56F8] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              Görevli ata
            </button>
          </div>
          <ul className="divide-y divide-slate-100">
            {team.assigned.map((person) => (
              <li key={person.profile_id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span>{person.full_name}</span>
                <button
                  type="button"
                  disabled={busy === person.profile_id}
                  onClick={() => void runAction(person.profile_id, async () => {
                    const response = await fetch(`/api/staff/events/${event.id}/team?profileId=${encodeURIComponent(person.profile_id)}`, { method: 'DELETE' });
                    if (!response.ok) throw new Error(await responseError(response));
                  })}
                  className="text-xs font-medium text-red-600 hover:underline"
                >
                  Kaldır
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section>
        <h2 className="mb-3 text-sm font-semibold text-[#221C46]">Hızlı işlemler</h2>
        <ul className="grid gap-3">
          {TOOLS.map((tool) => {
            const Icon = tool.icon;
            return (
              <li key={tool.label}>
                <Link href={tool.href(event.id)} className="flex items-start gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFEBFF] text-[#6E56F8]"><Icon className="h-5 w-5" /></span>
                  <span><span className="block text-sm font-semibold text-[#221C46]">{tool.label}</span><span className="mt-0.5 block text-xs text-slate-500">{tool.hint}</span></span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
