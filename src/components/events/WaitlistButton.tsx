"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { userErrorMessage } from "@/lib/i18n/error-messages";

export type WaitlistButtonProps = {
  /** Event UUID or slug (the API accepts both). */
  eventId: string;
  /** Days to keep for the automatic registration (the join button registers for every day too). */
  dayIds: string[];
  /** Server-rendered state: the caller's place in line, or null when not waiting. */
  initialPosition: number | null;
  /** Paid events: the promoted person has 24 hours to pay. */
  hasFee?: boolean;
  /** Smaller layout for lists (Etkinliklerim). */
  compact?: boolean;
};

/**
 * "Bekleme listesine katıl" / "Listeden çık" for a full event (WAIT-01). When a seat frees up the
 * first person in line is registered automatically and gets one e-mail; nothing to click here.
 */
export function WaitlistButton({
  eventId,
  dayIds,
  initialPosition,
  hasFee = false,
  compact = false,
}: WaitlistButtonProps) {
  const router = useRouter();
  const [position, setPosition] = useState<number | null>(initialPosition);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const url = `/api/events/${encodeURIComponent(eventId)}/waitlist`;

  async function join() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dayIds }),
      });
      const payload = (await response.json().catch(() => null)) as {
        position?: number;
        code?: string;
        error?: string;
      } | null;
      if (!response.ok) {
        // A seat opened in the meantime: reload so the normal join button shows.
        if (
          payload?.code === "SEATS_AVAILABLE" ||
          payload?.code === "ALREADY_REGISTERED"
        )
          router.refresh();
        setError(userErrorMessage(payload, "Bekleme listesine eklenemedin."));
        return;
      }
      setPosition(typeof payload?.position === "number" ? payload.position : 1);
    } catch {
      setError("Bağlantı hatası. Tekrar dene.");
    } finally {
      setLoading(false);
    }
  }

  async function leave() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(url, { method: "DELETE" });
      const payload = (await response.json().catch(() => null)) as {
        code?: string;
        error?: string;
      } | null;
      if (!response.ok) {
        setError(userErrorMessage(payload, "Listeden çıkılamadı."));
        return;
      }
      setPosition(null);
      router.refresh();
    } catch {
      setError("Bağlantı hatası. Tekrar dene.");
    } finally {
      setLoading(false);
    }
  }

  const waiting = position !== null;

  return (
    <div className={compact ? "space-y-2" : "space-y-3"} data-testid="waitlist">
      {waiting ? (
        <div className="rounded-2xl bg-grape-50 px-3 py-2.5 ring-1 ring-grape-100">
          <p className="text-sm font-semibold text-ink">
            Sıradaki {position}. kişisin
          </p>
          {!compact ? (
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">
              Yer açılınca kaydın otomatik yapılır ve sana e-posta göndeririz.
              {hasFee
                ? " Ücretli etkinlikte ödemeyi 24 saat içinde yapman gerekir."
                : ""}
            </p>
          ) : null}
        </div>
      ) : !compact ? (
        <p className="text-xs leading-relaxed text-ink-muted">
          Listeye katıl; biri vazgeçerse kaydın otomatik yapılır.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs font-medium text-rose-600">
          {error}
        </p>
      ) : null}
      {waiting ? (
        <button
          type="button"
          onClick={leave}
          disabled={loading}
          className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-white px-4 text-sm font-semibold text-ink ring-1 ring-grape-100 transition hover:bg-grape-50 disabled:opacity-50"
        >
          {loading ? "Bekleyin…" : "Listeden çık"}
        </button>
      ) : (
        <button
          type="button"
          onClick={join}
          disabled={loading}
          className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-grape-600 px-4 text-sm font-semibold text-white shadow-md transition hover:bg-grape-700 disabled:opacity-50"
        >
          {loading ? "Bekleyin…" : "Bekleme listesine katıl"}
        </button>
      )}
    </div>
  );
}
