import { afterEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@/utils/supabase/server";
import { decryptCheckinToken } from "@/lib/checkin-token";
import {
  jsonRequest,
  makeSession,
  mockSession,
  routeParams,
  SESSIONS,
} from "../helpers";
import * as waitlist from "@/app/api/events/[id]/waitlist/route";
import * as token from "@/app/api/registrations/[id]/token/route";
import { parseWaitlistBody } from "@/lib/data/waitlist";
import { dataErrorMessage } from "@/lib/data/errors";
import {
  DAY_1,
  EVENT_ID,
  STUDENT_A,
  record,
  registrationsDb,
  rpcError,
} from "../registrations/fake-db";

const A = makeSession("student", STUDENT_A, "Ayşe");
const REG_A = "11111111-0000-4000-8000-000000000001";
const SLUG = "abana-gezisi";

function useDb(fake: ReturnType<typeof registrationsDb>) {
  vi.mocked(createClient).mockImplementation(
    (async () => fake.db) as unknown as typeof createClient,
  );
  return fake;
}

afterEach(() => vi.mocked(createClient).mockReset());

const params = (id = SLUG) => routeParams({ id });
const url = (id = SLUG) => `/api/events/${id}/waitlist`;

function fakeWithWaitlist(
  rpc: Parameters<typeof registrationsDb>[0]["rpc"] = {},
) {
  return useDb(
    registrationsDb({
      viewer: STUDENT_A,
      events: [{ id: EVENT_ID, slug: SLUG }],
      rpc,
    }),
  );
}

describe("parseWaitlistBody", () => {
  it("accepts an empty body and dedupes ids", () => {
    expect(parseWaitlistBody(null)).toMatchObject({
      ok: true,
      input: { dayIds: [], activityIds: [] },
    });
    expect(parseWaitlistBody({ dayIds: [DAY_1, DAY_1] })).toMatchObject({
      ok: true,
      input: { dayIds: [DAY_1] },
    });
  });
  it("rejects malformed ids and caps logistics", () => {
    expect(parseWaitlistBody({ dayIds: ["x"] })).toMatchObject({
      ok: false,
      status: 400,
      error: "Geçersiz gün",
    });
    expect(parseWaitlistBody({ activityIds: "x" })).toMatchObject({
      ok: false,
      error: "Geçersiz aktivite",
    });
    const out = parseWaitlistBody({
      logistics: { note: "n".repeat(900), extra: 1 },
    });
    expect(out.ok && out.input.logistics.note?.length).toBe(500);
  });
});

describe("/api/events/[id]/waitlist guards", () => {
  it("only students may use it", async () => {
    mockSession(null);
    expect((await waitlist.GET(jsonRequest(url()), params())).status).toBe(401);
    for (const session of [SESSIONS.staff, SESSIONS.admin]) {
      mockSession(session);
      expect(
        (await waitlist.POST(jsonRequest(url(), "POST", {}), params())).status,
      ).toBe(403);
      expect(
        (await waitlist.DELETE(jsonRequest(url(), "DELETE"), params())).status,
      ).toBe(403);
    }
  });

  it("legacy demo sessions read nothing and cannot write", async () => {
    mockSession(SESSIONS.student);
    const res = await waitlist.GET(jsonRequest(url()), params());
    expect(await res.json()).toEqual({ entry: null });
    expect(
      (await waitlist.POST(jsonRequest(url(), "POST", {}), params())).status,
    ).toBe(403);
  });

  it("unknown events are 404", async () => {
    fakeWithWaitlist();
    mockSession(A);
    expect(
      (
        await waitlist.POST(
          jsonRequest(url("nope"), "POST", {}),
          params("nope"),
        )
      ).status,
    ).toBe(404);
  });
});

describe("/api/events/[id]/waitlist flow", () => {
  it("POST joins through join_waitlist with the chosen days and returns the place in line", async () => {
    const fake = fakeWithWaitlist({
      join_waitlist: () => ({
        data: { status: "waiting", position: 3 },
        error: null,
      }),
    });
    mockSession(A);
    const res = await waitlist.POST(
      jsonRequest(url(), "POST", { dayIds: [DAY_1] }),
      params(),
    );
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ status: "waiting", position: 3 });
    const call = fake.calls.find((c) => c.table === "rpc:join_waitlist");
    expect(call?.args[0]).toMatchObject({
      p_event_id: EVENT_ID,
      p_day_ids: [DAY_1],
      p_activity_ids: [],
    });
  });

  it("maps RPC refusals to coded errors (seats free, already registered, closed)", async () => {
    mockSession(A);
    for (const [code, status] of [
      ["SEATS_AVAILABLE", 409],
      ["ALREADY_REGISTERED", 409],
      ["REGISTRATION_CLOSED", 400],
    ] as const) {
      fakeWithWaitlist({ join_waitlist: () => rpcError(code) });
      const res = await waitlist.POST(jsonRequest(url(), "POST", {}), params());
      expect(res.status).toBe(status);
      expect(await res.json()).toEqual({ error: dataErrorMessage(code), code });
    }
  });

  it("GET returns only the caller's own waiting entry (position and queue length, no names)", async () => {
    fakeWithWaitlist({
      my_waitlist: () => ({
        data: [
          {
            waitlist_id: "w1",
            event_id: EVENT_ID,
            status: "waiting",
            queue_position: 2,
            waiting_total: 5,
            created_at: "2027-04-01T09:00:00Z",
            promoted_registration_id: null,
            end_reason: null,
          },
        ],
        error: null,
      }),
    });
    mockSession(A);
    const res = await waitlist.GET(jsonRequest(url()), params());
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const body = await res.json();
    expect(body.entry).toMatchObject({
      status: "waiting",
      position: 2,
      waitingTotal: 5,
    });
    expect(JSON.stringify(body)).not.toMatch(/profile|name|email/i);
  });

  it("DELETE leaves the line", async () => {
    fakeWithWaitlist({
      leave_waitlist: () => ({ data: { status: "left" }, error: null }),
    });
    mockSession(A);
    expect(
      await (
        await waitlist.DELETE(jsonRequest(url(), "DELETE"), params())
      ).json(),
    ).toEqual({ left: true });
  });
});

describe("QR token for a registration made by the waitlist", () => {
  it("issues a fresh token on first view when the database left none", async () => {
    let stored: Record<string, unknown> | null = null;
    const fake = useDb(
      registrationsDb({
        viewer: STUDENT_A,
        rows: [record({ checkin_token_encrypted: null } as never)],
        rpc: {
          issue_checkin_token: (args) => {
            stored = args;
            return { data: true, error: null };
          },
        },
      }),
    );
    mockSession(A);
    const res = await token.GET(
      jsonRequest(`/api/registrations/${REG_A}/token`),
      routeParams({ id: REG_A }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(stored).not.toBeNull();
    const args = stored as unknown as {
      p_token_hash: string;
      p_token_encrypted: string;
      p_registration_id: string;
    };
    expect(args.p_registration_id).toBe(REG_A);
    expect(args.p_token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(decryptCheckinToken(args.p_token_encrypted)).toBe(body.token);
    expect(
      fake.calls.filter((c) => c.table === "rpc:issue_checkin_token"),
    ).toHaveLength(1);
  });
});
