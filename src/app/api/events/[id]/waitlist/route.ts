import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/require-role";
import { getDb } from "@/lib/data/db";
import { demoForbidden, isLegacyDemo } from "@/lib/data/errors";
import {
  registrationErrorResponse,
  resolveEventId,
} from "@/lib/data/registrations";
import {
  getMyWaitingEntry,
  joinWaitlist,
  leaveWaitlist,
  parseWaitlistBody,
} from "@/lib/data/waitlist";

/**
 * Waitlist of one event, for the signed-in student only (WAIT-01).
 *   GET    → { entry } the caller's waiting entry (position, queue length) or null
 *   POST   → join (idempotent), { position }; 409 SEATS_AVAILABLE when seats are free
 *   DELETE → leave, { left }
 * Nobody can see other people's names or positions. Joining or leaving sends no e-mail.
 */

type Params = { params: Promise<{ id: string }> };

const NO_STORE = { "Cache-Control": "no-store" };
const NOT_FOUND = { error: "Etkinlik bulunamadı", code: "NOT_FOUND" };

export async function GET(_request: Request, { params }: Params) {
  const auth = await requireRole(["student"]);
  if (!auth.ok) return auth.response;
  const { id } = await params;
  if (isLegacyDemo(auth.user))
    return NextResponse.json({ entry: null }, { headers: NO_STORE });
  try {
    const db = await getDb();
    const eventId = await resolveEventId(db, decodeURIComponent(id));
    if (!eventId)
      return NextResponse.json(NOT_FOUND, { status: 404, headers: NO_STORE });
    const entry = await getMyWaitingEntry(db, eventId);
    return NextResponse.json({ entry }, { headers: NO_STORE });
  } catch (error) {
    return registrationErrorResponse(error, "Bekleme listesi yüklenemedi");
  }
}

export async function POST(request: Request, { params }: Params) {
  const auth = await requireRole(["student"]);
  if (!auth.ok) return auth.response;
  const { id } = await params;
  const parsed = parseWaitlistBody(await request.json().catch(() => null));
  if (!parsed.ok)
    return NextResponse.json(
      { error: parsed.error },
      { status: parsed.status },
    );
  if (isLegacyDemo(auth.user)) return demoForbidden();
  try {
    const db = await getDb();
    const eventId = await resolveEventId(db, decodeURIComponent(id));
    if (!eventId) return NextResponse.json(NOT_FOUND, { status: 404 });
    const { position } = await joinWaitlist(db, eventId, parsed.input);
    return NextResponse.json({ status: "waiting", position }, { status: 201 });
  } catch (error) {
    return registrationErrorResponse(error, "Bekleme listesine eklenemedin");
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  const auth = await requireRole(["student"]);
  if (!auth.ok) return auth.response;
  const { id } = await params;
  if (isLegacyDemo(auth.user)) return demoForbidden();
  try {
    const db = await getDb();
    const eventId = await resolveEventId(db, decodeURIComponent(id));
    if (!eventId) return NextResponse.json(NOT_FOUND, { status: 404 });
    const result = await leaveWaitlist(db, eventId);
    return NextResponse.json(result);
  } catch (error) {
    return registrationErrorResponse(error, "Bekleme listesinden çıkılamadı");
  }
}
