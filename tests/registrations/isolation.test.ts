/**
 * Registration isolation tests (REG-01: Supabase).
 * Coverage kept from the in-memory version: list scoping, no cross-student read / token / cancel,
 * and no token material in responses. RLS is simulated by the fake Db (owner-only rows); the routes
 * also check ownership themselves, which `asAdmin: true` for a non-admin viewer exercises.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createClient } from '@/utils/supabase/server';
import { encryptCheckinToken } from '@/lib/checkin-token';
import { jsonRequest, makeSession, mockSession, routeParams, SESSIONS } from '../helpers';
import { GET as listGET } from '@/app/api/registrations/route';
import { DELETE as regDELETE, GET as regGET } from '@/app/api/registrations/[id]/route';
import { GET as tokenGET } from '@/app/api/registrations/[id]/token/route';
import { STUDENT_A, STUDENT_B, record, registrationsDb } from './fake-db';

const A = makeSession('student', STUDENT_A, 'Ayşe');
const B = makeSession('student', STUDENT_B, 'Mehmet');
const MINE = record({ checkin_token_encrypted: encryptCheckinToken('tok-a') } as never);
const THEIRS = record({
  id: '11111111-0000-4000-8000-0000000000bb',
  profile_id: STUDENT_B,
  registration_no: 'ABN-2027-000002',
  checkin_token_encrypted: encryptCheckinToken('tok-b'),
} as never);

function as(viewer: string, leakyRls = false) {
  const fake = registrationsDb({ viewer, asAdmin: leakyRls, rows: [MINE, THEIRS] });
  vi.mocked(createClient).mockImplementation((async () => fake.db) as unknown as typeof createClient);
  return fake;
}

afterEach(() => vi.mocked(createClient).mockReset());

describe('registrations: students only see their own', () => {
  it('list endpoints are scoped to the caller', async () => {
    as(STUDENT_A);
    mockSession(A);
    const mine = (await (await listGET()).json()).registrations as Array<{ id: string }>;
    expect(mine.map((r) => r.id)).toEqual([MINE.id]);

    as(STUDENT_B, true); // even if RLS returned everything, the profile_id filter applies
    mockSession(B);
    const theirs = (await (await listGET()).json()).registrations as Array<{ id: string }>;
    expect(theirs.map((r) => r.id)).toEqual([THEIRS.id]);
  });

  it('a student cannot read, fetch the QR token of, or cancel another student’s registration', async () => {
    for (const leaky of [false, true]) {
      const fake = as(STUDENT_A, leaky);
      mockSession(A);
      const id = THEIRS.id;
      expect((await regGET(jsonRequest(`/api/registrations/${id}`), routeParams({ id }))).status).toBe(404);
      expect((await tokenGET(jsonRequest(`/api/registrations/${id}/token`), routeParams({ id }))).status).toBe(404);
      const del = await regDELETE(jsonRequest(`/api/registrations/${id}`, 'DELETE'), routeParams({ id }));
      expect(del.status).toBe(404);
      expect(fake.rpc).not.toHaveBeenCalled();
    }
  });

  it('registration responses never expose token material', async () => {
    as(STUDENT_A);
    mockSession(A);
    const one = await regGET(jsonRequest(`/api/registrations/${MINE.id}`), routeParams({ id: MINE.id }));
    const listed = await listGET();
    const text = JSON.stringify([await one.json(), await listed.json()]);
    expect(text).not.toMatch(/tokenHash|tokenEncrypted|checkin_token|tok-a/);
  });

  it('legacy cookie demo sessions see nothing', async () => {
    as(STUDENT_A, true);
    mockSession(SESSIONS.student);
    expect((await (await listGET()).json()).registrations).toEqual([]);
    expect((await regGET(jsonRequest(`/api/registrations/${MINE.id}`), routeParams({ id: MINE.id }))).status).toBe(404);
  });
});
