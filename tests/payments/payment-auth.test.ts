/**
 * PAY-01 regression tests (payment API authorization, no auto-approval).
 * Ownership: PAY-02 owns this file when it moves payments to Supabase; it may
 * adapt these tests but must keep equivalent coverage.
 *
 * These run only once PAY-01 is merged (see tests/helpers/features.ts); until
 * then they show as skipped.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { formRequest, jsonRequest, mockSession, SESSIONS } from '../helpers';
import { PAY01_MERGED } from '../helpers/features';

const IBAN = 'TR33 0006 1005 1978 6457 8413 26';
const PERFECT_TEXT = `HAVALE DEKONTU\nAlıcı IBAN: ${IBAN}\nAçıklama: ABN-7F2K\nİşlem Tutarı: 850,00 TL`;

// OCR is slow and needs tessdata; feed the route synthetic extracted text.
vi.mock('@/lib/payments/ocr', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/payments/ocr')>();
  return {
    ...actual,
    extractReceiptContent: vi.fn(async () => ({ text: PERFECT_TEXT, method: 'pdf-text', pageCount: 1 })),
  };
});

const claims = () => import('@/app/api/payments/claims/route');
const cash = () => import('@/app/api/payments/cash/route');
const custody = () => import('@/app/api/payments/custody/route');
const participants = () => import('@/app/api/payments/participants/route');

const PDF_BYTES = '%PDF-1.4\n% synthetic receipt for tests\n';
const OWN = { eventId: 'abana-2027', registrationNo: 'ABN-2027-000184' };

function uploadRequest() {
  return formRequest('/api/payments/claims', OWN, {
    name: 'dekont.pdf',
    type: 'application/pdf',
    content: PDF_BYTES,
  });
}

describe.skipIf(!PAY01_MERGED)('payments: unauthenticated', () => {
  beforeEach(() => mockSession(null));

  it.each([
    ['GET claims', async () => (await claims()).GET(jsonRequest('/api/payments/claims'))],
    ['POST claims', async () => (await claims()).POST(uploadRequest())],
    ['PATCH claims', async () => (await claims()).PATCH(jsonRequest('/api/payments/claims', 'PATCH', { claimId: 'x', approve: true }))],
    ['GET cash', async () => (await cash()).GET(jsonRequest('/api/payments/cash?token=x'))],
    ['POST cash create', async () => (await cash()).POST(jsonRequest('/api/payments/cash', 'POST', { action: 'create', ...OWN }))],
    ['POST cash accept', async () => (await cash()).POST(jsonRequest('/api/payments/cash', 'POST', { action: 'accept', token: 'x' }))],
    ['GET custody', async () => (await custody()).GET(jsonRequest('/api/payments/custody?eventId=abana-2027'))],
    ['POST custody', async () => (await custody()).POST(jsonRequest('/api/payments/custody', 'POST', { action: 'create', eventId: 'abana-2027', amount: 10, channel: 'cash' }))],
    ['GET participants', async () => (await participants()).GET(jsonRequest('/api/payments/participants?eventId=abana-2027'))],
  ])('%s → 401', async (_name, call) => {
    expect((await call()).status).toBe(401);
  });
});

describe.skipIf(!PAY01_MERGED)('payments: student limits', () => {
  it('a student cannot approve a claim (403)', async () => {
    mockSession(SESSIONS.admin);
    const list = await (await (await claims()).GET(jsonRequest('/api/payments/claims'))).json();
    const claimId: string = list.claims[0].id;

    mockSession(SESSIONS.student);
    const res = await (await claims()).PATCH(
      jsonRequest('/api/payments/claims', 'PATCH', { claimId, approve: true, disclaimerAck: true })
    );
    expect(res.status).toBe(403);
  });

  it('a student cannot accept cash (403)', async () => {
    mockSession(SESSIONS.student);
    const res = await (await cash()).POST(jsonRequest('/api/payments/cash', 'POST', { action: 'accept', token: 'x' }));
    expect(res.status).toBe(403);
  });

  it('a perfect-match upload stays awaiting_review and the student list has no receiptDataUrl', async () => {
    mockSession(SESSIONS.student);
    const upload = await (await claims()).POST(uploadRequest());
    expect(upload.status).toBe(200);
    const body = await upload.json();
    expect(body.claim?.status ?? body.status).toBe('awaiting_review');
    expect(body.claim?.autoApproved ?? false).toBe(false);

    const res = await (await claims()).GET(jsonRequest('/api/payments/claims'));
    expect(res.status).toBe(200);
    const { claims: rows } = await res.json();
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.registrationNo).toBe(OWN.registrationNo);
      expect(row).not.toHaveProperty('receiptDataUrl');
      expect(row.ocr?.rawText).toBeUndefined();
    }

    mockSession(SESSIONS.admin);
    const participant = await (
      await (await participants()).GET(
        jsonRequest(`/api/payments/participants?eventId=${OWN.eventId}&registrationNo=${OWN.registrationNo}`)
      )
    ).json();
    expect(participant.participant.paymentStatus).toBe('claimed');
  });

  it('another student cannot upload for or read the demo student’s participant row (403)', async () => {
    mockSession(SESSIONS.otherStudent);
    expect((await (await claims()).POST(uploadRequest())).status).toBe(403);
    const res = await (await participants()).GET(
      jsonRequest(`/api/payments/participants?eventId=${OWN.eventId}&registrationNo=${OWN.registrationNo}`)
    );
    expect(res.status).toBe(403);
  });
});

describe.skipIf(!PAY01_MERGED)('payments: cash hand-off', () => {
  async function createOwnHandoff() {
    mockSession(SESSIONS.student);
    const res = await (await cash()).POST(jsonRequest('/api/payments/cash', 'POST', { action: 'create', ...OWN }));
    expect(res.status).toBe(200);
    return (await res.json()).handoff.token as string;
  }

  it('the owning student polls status fields only; others get 403; staff sees the full record', async () => {
    const token = await createOwnHandoff();

    const own = await (await cash()).GET(jsonRequest(`/api/payments/cash?token=${token}`));
    expect(own.status).toBe(200);
    expect(own.headers.get('cache-control')).toBe('no-store');
    expect(Object.keys((await own.json()).handoff).sort()).toEqual(['amount', 'consumedAt', 'expiresAt']);

    mockSession(SESSIONS.otherStudent);
    expect((await (await cash()).GET(jsonRequest(`/api/payments/cash?token=${token}`))).status).toBe(403);

    mockSession(SESSIONS.staff);
    const full = await (await (await cash()).GET(jsonRequest(`/api/payments/cash?token=${token}`))).json();
    expect(full.handoff.token).toBe(token);
    expect(full.handoff.registrationNo).toBe(OWN.registrationNo);
  });

  it('staff cannot create a hand-off QR (403)', async () => {
    mockSession(SESSIONS.staff);
    const res = await (await cash()).POST(jsonRequest('/api/payments/cash', 'POST', { action: 'create', ...OWN }));
    expect(res.status).toBe(403);
  });

  it('the accepter comes from the session, not the body; the student poll then shows consumedAt', async () => {
    const token = await createOwnHandoff();

    mockSession(SESSIONS.staff);
    const res = await (await cash()).POST(
      jsonRequest('/api/payments/cash', 'POST', { action: 'accept', token, staffId: 'evil', staffName: 'Evil' })
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.participant.paymentStatus).toBe('paid');
    expect(body.participant.custodianStaffId).toBe(SESSIONS.staff.userId);
    expect(body.participant.custodianName).toBe(SESSIONS.staff.name);

    mockSession(SESSIONS.student);
    const poll = await (await (await cash()).GET(jsonRequest(`/api/payments/cash?token=${token}`))).json();
    expect(poll.handoff.consumedAt).toBeTruthy();
  });
});

describe.skipIf(!PAY01_MERGED)('payments: review and cancel', () => {
  it('the reviewer comes from the admin session, not the body', async () => {
    mockSession(SESSIONS.student);
    const upload = await (await (await claims()).POST(uploadRequest())).json();
    const claimId: string = upload.claim.id;

    mockSession(SESSIONS.admin);
    const res = await (await claims()).PATCH(
      jsonRequest('/api/payments/claims', 'PATCH', {
        claimId,
        approve: true,
        disclaimerAck: true,
        reviewerId: 'evil',
        reviewerName: 'Evil',
      })
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.claim.reviewedById).toBe(SESSIONS.admin.userId);
    expect(body.claim.reviewedByName).toBe(SESSIONS.admin.name);
    expect(body.participant.paymentStatus).toBe('paid');
  });

  it('the owning student can cancel a pending claim; an admin cannot cancel for them (403)', async () => {
    mockSession(SESSIONS.student);
    const upload = await (await (await claims()).POST(uploadRequest())).json();
    const claimId: string = upload.claim.id;
    const cancelBody = { claimId, cancel: true, ...OWN };

    mockSession(SESSIONS.admin);
    expect((await (await claims()).PATCH(jsonRequest('/api/payments/claims', 'PATCH', cancelBody))).status).toBe(403);

    mockSession(SESSIONS.otherStudent);
    expect((await (await claims()).PATCH(jsonRequest('/api/payments/claims', 'PATCH', cancelBody))).status).toBe(403);

    mockSession(SESSIONS.student);
    const res = await (await claims()).PATCH(jsonRequest('/api/payments/claims', 'PATCH', cancelBody));
    expect(res.status).toBe(200);
    expect((await res.json()).participant.paymentStatus).toBe('pending');
  });
});

describe.skipIf(!PAY01_MERGED)('payments: custody', () => {
  it('from and to come from the sessions, not the body', async () => {
    mockSession(SESSIONS.staff);
    const created = await (
      await (await custody()).POST(
        jsonRequest('/api/payments/custody', 'POST', {
          action: 'create',
          eventId: 'abana-2027',
          amount: 850,
          channel: 'cash',
          fromStaffId: 'evil',
          fromStaffName: 'Evil',
        })
      )
    ).json();
    expect(created.transfer.fromStaffId).toBe(SESSIONS.staff.userId);

    mockSession(SESSIONS.admin);
    const res = await (await custody()).POST(
      jsonRequest('/api/payments/custody', 'POST', {
        action: 'complete',
        token: created.transfer.token,
        toStaffId: 'evil',
        toStaffName: 'Evil',
      })
    );
    expect(res.status).toBe(200);
    const { transfer } = await res.json();
    expect(transfer.status).toBe('completed');
    expect(transfer.toStaffId).toBe(SESSIONS.admin.userId);
    expect(transfer.toStaffName).toBe(SESSIONS.admin.name);
  });
});

describe.skipIf(!PAY01_MERGED)('payments: input validation (400)', () => {
  const base = { action: 'create', eventId: 'abana-2027', amount: 10, channel: 'cash' };

  it.each([
    ['amount 0', { ...base, amount: 0 }],
    ['amount over 1,000,000', { ...base, amount: 1_000_001 }],
    ['amount as string', { ...base, amount: '10' }],
    ['unknown channel', { ...base, channel: 'crypto' }],
    ['note over 1000 chars', { ...base, note: 'a'.repeat(1001) }],
    ['event id over 200 chars', { ...base, eventId: 'e'.repeat(201) }],
  ])('custody create: %s', async (_name, body) => {
    mockSession(SESSIONS.staff);
    const res = await (await custody()).POST(jsonRequest('/api/payments/custody', 'POST', body));
    expect(res.status).toBe(400);
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('cash accept with an over-long token', async () => {
    mockSession(SESSIONS.staff);
    const res = await (await cash()).POST(
      jsonRequest('/api/payments/cash', 'POST', { action: 'accept', token: 't'.repeat(201) })
    );
    expect(res.status).toBe(400);
  });

  it('claims PATCH with a malformed body', async () => {
    mockSession(SESSIONS.admin);
    const res = await (await claims()).PATCH(jsonRequest('/api/payments/claims', 'PATCH', { claimId: '', approve: true }));
    expect(res.status).toBe(400);
  });
});
