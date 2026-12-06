/**
 * Registration isolation tests (in-memory store).
 * Ownership: REG-01 owns this file when it moves registrations to Supabase; it
 * may adapt these tests but must keep equivalent coverage.
 */
import { describe, expect, it } from 'vitest';
import { jsonRequest, mockSession, routeParams, SESSIONS } from '../helpers';
import { GET as listGET, POST as createPOST } from '@/app/api/registrations/route';
import { DELETE as regDELETE, GET as regGET } from '@/app/api/registrations/[id]/route';
import { GET as tokenGET } from '@/app/api/registrations/[id]/token/route';

const SEEDED_ID = 'demo-reg-abana-ayse'; // owned by SESSIONS.student

async function registerOtherStudent() {
  mockSession(SESSIONS.otherStudent);
  const res = await createPOST(
    jsonRequest('/api/registrations', 'POST', { eventId: 'abana-2027', dayIds: ['abana-d1'] })
  );
  expect(res.status).toBe(201);
  return (await res.json()).registration as { id: string; registrationNo: string };
}

describe('registrations: students only see their own', () => {
  it('list endpoints are scoped to the caller', async () => {
    const other = await registerOtherStudent();

    mockSession(SESSIONS.student);
    const mine = (await (await listGET()).json()).registrations as Array<{ id: string }>;
    expect(mine.map((r) => r.id)).toContain(SEEDED_ID);
    expect(mine.map((r) => r.id)).not.toContain(other.id);

    mockSession(SESSIONS.otherStudent);
    const theirs = (await (await listGET()).json()).registrations as Array<{ id: string }>;
    expect(theirs.map((r) => r.id)).toEqual([other.id]);
  });

  it('a student cannot read, fetch the QR token of, or cancel another student’s registration', async () => {
    const other = await registerOtherStudent();

    mockSession(SESSIONS.student);
    expect((await regGET(jsonRequest(`/api/registrations/${other.id}`), routeParams({ id: other.id }))).status).toBe(404);
    expect(
      (await tokenGET(jsonRequest(`/api/registrations/${other.id}/token`), routeParams({ id: other.id }))).status
    ).toBe(404);
    const del = await regDELETE(jsonRequest(`/api/registrations/${other.id}`, 'DELETE'), routeParams({ id: other.id }));
    expect(del.status).toBeGreaterThanOrEqual(400);

    mockSession(SESSIONS.otherStudent);
    const still = await regGET(jsonRequest(`/api/registrations/${other.id}`), routeParams({ id: other.id }));
    expect(still.status).toBe(200);
    expect((await still.json()).registration.status).not.toBe('cancelled');

    expect((await regGET(jsonRequest(`/api/registrations/${SEEDED_ID}`), routeParams({ id: SEEDED_ID }))).status).toBe(404);
  });

  it('registration responses never expose token material', async () => {
    mockSession(SESSIONS.student);
    const res = await regGET(jsonRequest(`/api/registrations/${SEEDED_ID}`), routeParams({ id: SEEDED_ID }));
    const text = JSON.stringify(await res.json());
    expect(text).not.toMatch(/tokenHash|tokenEncrypted/);
  });
});
