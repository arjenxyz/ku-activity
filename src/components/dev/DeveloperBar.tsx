'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { AppRole } from '@/lib/auth/roles';

type DevSession = { role: AppRole; developer?: boolean; profileRole?: AppRole };

const OPTIONS: { role: AppRole; label: string }[] = [
  { role: 'admin', label: 'Yönetici' },
  { role: 'staff', label: 'Görevli' },
  { role: 'student', label: 'Öğrenci' },
];

/**
 * Yalnızca sunucu oturumu `developer: true` döndürdüğünde görünen küçük rol değiştirici.
 * Görünürlük bir güvenlik sınırı değildir: yetki kararını sunucu verir.
 */
export function DeveloperBar() {
  const router = useRouter();
  const [session, setSession] = useState<DevSession | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    void fetch('/api/session', { cache: 'no-store' })
      .then((r) => r.json())
      .then((payload: { session?: DevSession | null }) => {
        if (alive && payload?.session?.developer) setSession(payload.session);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  if (!session) return null;

  async function switchTo(role: AppRole) {
    setBusy(true);
    try {
      const res = await fetch('/api/dev/view', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ role }),
      });
      const payload = (await res.json().catch(() => null)) as { role?: AppRole; home?: string } | null;
      if (res.ok && payload?.role) {
        setSession((s) => (s ? { ...s, role: payload.role! } : s));
        router.push(payload.home ?? '/');
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed bottom-3 left-3 z-[60] print:hidden">
      {open ? (
        <div className="flex items-center gap-1 rounded-full border border-[#DCD4FF] bg-white/95 p-1 text-xs shadow-lg backdrop-blur">
          <span className="px-2 font-semibold text-[#5A41E0]">Geliştirici</span>
          {OPTIONS.map((o) => (
            <button
              key={o.role}
              type="button"
              disabled={busy}
              onClick={() => void switchTo(o.role)}
              className={`rounded-full px-3 py-1.5 font-semibold transition ${
                session.role === o.role ? 'bg-[#6E56F8] text-white' : 'text-[#221C46] hover:bg-[#F5F2FF]'
              }`}
              aria-pressed={session.role === o.role}
            >
              {o.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-full px-2 py-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="Kapat"
          >
            ×
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="rounded-full border border-[#DCD4FF] bg-white/95 px-3 py-1.5 text-xs font-semibold text-[#5A41E0] shadow-lg backdrop-blur"
        >
          Geliştirici · {OPTIONS.find((o) => o.role === session.role)?.label}
        </button>
      )}
    </div>
  );
}
