import type { Json } from "@/types/database";
import { isUuid, type Db } from "@/lib/data/db";

/**
 * Waitlist (WAIT-01, migration 015). Every rule lives in the database:
 * `join_waitlist` / `leave_waitlist` check role, capacity and deadline under the event row lock,
 * promotion runs in triggers in the same transaction that frees a seat. This module only
 * validates input and shapes results for the UI. Nobody can read other people's names or places.
 */

export type WaitlistStatus = "waiting" | "promoted" | "left" | "expired";

export type WaitlistEntry = {
  waitlistId: string;
  eventId: string;
  status: WaitlistStatus;
  /** 1-based place in line while waiting, otherwise null. */
  position: number | null;
  /** How many people are waiting in total (no names). */
  waitingTotal: number;
  createdAt: string;
  promotedRegistrationId: string | null;
  endReason: string | null;
};

export type WaitlistInput = {
  dayIds: string[];
  activityIds: string[];
  logistics: { transport?: string; meal?: string; note?: string };
};

const MAX_IDS = 50;

function cleanIds(value: unknown): string[] | null {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > MAX_IDS) return null;
  const ids = value
    .filter((item) => typeof item === "string" && item.trim())
    .map((item) => (item as string).trim());
  if (ids.some((id) => !isUuid(id))) return null;
  return [...new Set(ids)];
}

function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.trim().slice(0, max);
  return text || undefined;
}

/** Validates the POST body (same limits as registration). An empty body is fine. */
export function parseWaitlistBody(
  body: unknown,
):
  | { ok: true; input: WaitlistInput }
  | { ok: false; status: number; error: string } {
  const o =
    body && typeof body === "object" && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : {};
  const dayIds = cleanIds(o.dayIds);
  if (!dayIds) return { ok: false, status: 400, error: "Geçersiz gün" };
  const activityIds = cleanIds(o.activityIds);
  if (!activityIds)
    return { ok: false, status: 400, error: "Geçersiz aktivite" };
  const raw =
    o.logistics && typeof o.logistics === "object"
      ? (o.logistics as Record<string, unknown>)
      : {};
  return {
    ok: true,
    input: {
      dayIds,
      activityIds,
      logistics: {
        transport: cleanText(raw.transport, 40),
        meal: cleanText(raw.meal, 40),
        note: cleanText(raw.note, 500),
      },
    },
  };
}

type MyWaitlistRow = {
  waitlist_id: string;
  event_id: string;
  status: string;
  queue_position: number | null;
  waiting_total: number | null;
  created_at: string;
  promoted_registration_id: string | null;
  end_reason: string | null;
};

const STATUSES = new Set<WaitlistStatus>([
  "waiting",
  "promoted",
  "left",
  "expired",
]);

function present(row: MyWaitlistRow): WaitlistEntry {
  const status = (
    STATUSES.has(row.status as WaitlistStatus) ? row.status : "expired"
  ) as WaitlistStatus;
  return {
    waitlistId: row.waitlist_id,
    eventId: row.event_id,
    status,
    position: status === "waiting" ? (row.queue_position ?? null) : null,
    waitingTotal: row.waiting_total ?? 0,
    createdAt: row.created_at,
    promotedRegistrationId: row.promoted_registration_id,
    endReason: row.end_reason,
  };
}

/** The caller's own entries (newest first), optionally for some events only. */
export async function listMyWaitlist(
  db: Db,
  eventIds?: string[],
): Promise<WaitlistEntry[]> {
  const ids = eventIds?.filter(isUuid);
  if (eventIds && !ids?.length) return [];
  const { data, error } = await db.rpc(
    "my_waitlist",
    ids ? { p_event_ids: ids } : {},
  );
  if (error) throw error;
  return ((data ?? []) as MyWaitlistRow[]).map(present);
}

/** The caller's current waiting entry for one event, or null. */
export async function getMyWaitingEntry(
  db: Db,
  eventId: string,
): Promise<WaitlistEntry | null> {
  const rows = await listMyWaitlist(db, [eventId]);
  return rows.find((row) => row.status === "waiting") ?? null;
}

/** Joins (idempotent). Returns the place in line. Throws the RPC error (EVENT codes, SEATS_AVAILABLE). */
export async function joinWaitlist(
  db: Db,
  eventId: string,
  input: WaitlistInput,
): Promise<{ position: number }> {
  const logistics = Object.fromEntries(
    Object.entries(input.logistics).filter(([, value]) => value !== undefined),
  ) as Json;
  const { data, error } = await db.rpc("join_waitlist", {
    p_event_id: eventId,
    p_day_ids: input.dayIds,
    p_activity_ids: input.activityIds,
    p_logistics: logistics,
  });
  if (error) throw error;
  const position = Number((data as { position?: unknown } | null)?.position);
  return { position: Number.isFinite(position) && position > 0 ? position : 1 };
}

/** Leaves the line. `left` is false when the caller was not waiting. */
export async function leaveWaitlist(
  db: Db,
  eventId: string,
): Promise<{ left: boolean }> {
  const { data, error } = await db.rpc("leave_waitlist", {
    p_event_id: eventId,
  });
  if (error) throw error;
  return { left: (data as { status?: unknown } | null)?.status === "left" };
}
