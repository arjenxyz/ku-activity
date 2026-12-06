-- RLS + RPC tests for migrations 008, 009 and 010 (DB-02).
--
-- Run against the LOCAL database created by scripts/db-test.sh, with all
-- migrations applied. Everything runs in one transaction and is rolled back.
--
-- Any failed check raises an exception and stops the run (ON_ERROR_STOP).
-- Each passing check prints "ok - <description>".

\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = notice;
\o /dev/null

begin;

-- ---------------------------------------------------------------------------
-- Test helpers
-- ---------------------------------------------------------------------------
create schema tests;
grant usage on schema tests to authenticated, anon;

create function tests.ok(p_cond boolean, p_desc text) returns void
language plpgsql as $$
begin
  if p_cond is distinct from true then
    raise exception 'FAILED: %', p_desc;
  end if;
  raise notice 'ok - %', p_desc;
end $$;

-- Runs p_sql and expects error message p_expected (a code such as CLAIM_OPEN)
-- or SQLSTATE p_expected (such as 42501).
create function tests.throws(p_sql text, p_expected text, p_desc text) returns void
language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm = p_expected or sqlstate = p_expected then
      raise notice 'ok - % (%)', p_desc, p_expected;
      return;
    end if;
    raise exception 'FAILED: % — expected %, got % / %', p_desc, p_expected, sqlstate, sqlerrm;
  end;
  raise exception 'FAILED: % — expected %, but it succeeded', p_desc, p_expected;
end $$;

create function tests.affected(p_sql text) returns integer
language plpgsql as $$
declare n integer;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return n;
end $$;

-- Fixture lookups that ignore RLS (owner rights), so tests can name rows.
create function tests.event(p_slug text) returns uuid
language sql stable security definer as $$ select id from public.events where slug = p_slug $$;

create function tests.reg(p_slug text, p_user text) returns uuid
language sql stable security definer as $$
  select r.id from public.event_registrations r join public.events e on e.id = r.event_id
   where e.slug = p_slug and r.profile_id = ('00000000-0000-0000-0000-0000000000' || p_user)::uuid
   order by r.registered_at desc, r.status = 'cancelled' limit 1 $$;

create function tests.pay(p_slug text, p_user text) returns public.payments
language sql stable security definer as $$
  select p.* from public.payments p where p.registration_id = tests.reg(p_slug, p_user) $$;

create function tests.as_user(p_user text) returns void
language sql as $$
  select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000' || p_user, true) $$;

create function tests.audits(p_action text) returns integer
language sql stable security definer as $$
  select count(*)::integer from public.audit_logs where action = p_action $$;

grant execute on all functions in schema tests to authenticated, anon;

-- ---------------------------------------------------------------------------
-- Fixtures (as the database owner)
-- a1 admin, a2 student 1, a3 student 2, a4 staff (assigned to p1),
-- a5 staff (not assigned), a6 student 3
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@test.local',  '{"full_name":"Admin"}'),
  ('00000000-0000-0000-0000-0000000000a2', 's1@test.local',     '{"full_name":"Öğrenci Bir","phone":"5550001"}'),
  ('00000000-0000-0000-0000-0000000000a3', 's2@test.local',     '{"full_name":"Öğrenci İki"}'),
  ('00000000-0000-0000-0000-0000000000a4', 'staffa@test.local', '{"full_name":"Görevli A"}'),
  ('00000000-0000-0000-0000-0000000000a5', 'staffb@test.local', '{"full_name":"Görevli B"}'),
  ('00000000-0000-0000-0000-0000000000a6', 's3@test.local',     '{"full_name":"Öğrenci Üç"}');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000a1';
update public.profiles set role = 'staff' where id in ('00000000-0000-0000-0000-0000000000a4',
                                                       '00000000-0000-0000-0000-0000000000a5');
update public.profiles
   set registration_status = 'approved', is_active = true, approval_code = null
 where id in (
   '00000000-0000-0000-0000-0000000000a1',
   '00000000-0000-0000-0000-0000000000a2',
   '00000000-0000-0000-0000-0000000000a3',
   '00000000-0000-0000-0000-0000000000a4',
   '00000000-0000-0000-0000-0000000000a5',
   '00000000-0000-0000-0000-0000000000a6'
 );

insert into storage.objects (bucket_id, name) values ('public-assets', 'sponsors/logo.png');

-- ===========================================================================
-- Admin creates a paid event (p1), a free event (f1) and an empty event (x1)
-- ===========================================================================
set local role authenticated;
select tests.as_user('a1');

select public.admin_save_event(null, jsonb_build_object(
  'slug', 'p1', 'title', 'Ücretli', 'status', 'registration_open', 'capacity', 10,
  'starts_at', now() + interval '10 days', 'ends_at', now() + interval '10 days',
  'registration_deadline', now() + interval '5 days', 'registration_prefix', 'ABN-2027', 'fee_amount', 150,
  'days', jsonb_build_array(jsonb_build_object('day_date', (current_date + 10)::text))));
select public.admin_save_event(null, jsonb_build_object(
  'slug', 'f1', 'title', 'Ücretsiz', 'status', 'registration_open', 'capacity', 10,
  'starts_at', now() + interval '10 days', 'ends_at', now() + interval '10 days',
  'registration_deadline', now() + interval '5 days',
  'days', jsonb_build_array(jsonb_build_object('day_date', (current_date + 10)::text))));
select public.admin_save_event(null, jsonb_build_object(
  'slug', 'x1', 'title', 'Boş', 'status', 'registration_open', 'capacity', 10, 'fee_amount', 50,
  'starts_at', now() + interval '10 days', 'ends_at', now() + interval '10 days',
  'days', jsonb_build_array(jsonb_build_object('day_date', (current_date + 10)::text))));

-- staff A assigned to p1 (through RLS as admin): audited as staff.assign
insert into public.event_staff_assignments (event_id, profile_id)
values (tests.event('p1'), '00000000-0000-0000-0000-0000000000a4');
select tests.ok(tests.audits('staff.assign') = 1, 'assigning staff writes a staff.assign audit row');

-- ===========================================================================
-- Registrations create payment rows on paid events only
-- ===========================================================================
select tests.as_user('a2');
select public.register_for_event(tests.event('p1'), array(select id from public.event_days where event_id = tests.event('p1')),
  '{}', '{}', 'h-s1-p1', 'enc', 'EMS-AAAAA2');
select public.register_for_event(tests.event('f1'), array(select id from public.event_days where event_id = tests.event('f1')),
  '{}', '{}', 'h-s1-f1', 'enc', 'EMS-AAAAA3');
select tests.as_user('a3');
select public.register_for_event(tests.event('p1'), array(select id from public.event_days where event_id = tests.event('p1')),
  '{}', '{}', 'h-s2-p1', 'enc', 'EMS-BBBBB2');
select tests.as_user('a6');
select public.register_for_event(tests.event('p1'), array(select id from public.event_days where event_id = tests.event('p1')),
  '{}', '{}', 'h-s3-p1', 'enc', 'EMS-CCCCC2');

select tests.ok((select (p).amount_due = 150 and (p).status = 'pending' and (p).amount_paid = 0
                        and (p).payment_code ~ '^ABN-2027-[A-HJ-NP-Z2-9]{4}$'
                   from tests.pay('p1', 'a2') p),
  'registering for a paid event creates a pending payment with code <prefix>-XXXX');
select tests.ok((select count(*) = 0 from public.payments where registration_id = tests.reg('f1', 'a2')),
  'registering for a free event creates no payment row');

reset role;
select tests.ok(public.registration_fee_cleared(tests.reg('f1', 'a2')), 'free event without payment row is cleared');
select tests.ok(not public.registration_fee_cleared(tests.reg('p1', 'a2')), 'pending payment is not cleared');
do $$
begin
  begin
    delete from public.payments where registration_id = tests.reg('p1', 'a3');
    perform tests.ok(not public.registration_fee_cleared(tests.reg('p1', 'a3')),
      'paid event with no payment row is not cleared');
    raise exception 'UNDO';
  exception when others then
    if sqlerrm <> 'UNDO' then raise; end if;
  end;
end $$;
select tests.ok(not public.registration_fee_cleared(gen_random_uuid()), 'unknown registration is not cleared');
set local role authenticated;

-- ===========================================================================
-- Direct writes are refused
-- ===========================================================================
select tests.as_user('a2');
select tests.throws($q$ insert into public.payments (registration_id, event_id, amount_due, payment_code, status)
  values (tests.reg('f1','a2'), tests.event('f1'), 0, 'X-1', 'paid') $q$, '42501', 'student cannot insert payments');
select tests.throws($q$ update public.payments set status = 'paid' $q$, '42501', 'student cannot update payments');
select tests.throws($q$ delete from public.payments $q$, '42501', 'student cannot delete payments');
select tests.throws($q$ insert into public.payment_claims (payment_id, receipt_path, receipt_file_name, receipt_mime,
  confidence, extract_method, submitted_by, status)
  values ((tests.pay('p1','a2')).id, 'x', 'x', 'application/pdf', 'strong', 'ocr',
          '00000000-0000-0000-0000-0000000000a2', 'approved') $q$, '42501', 'student cannot insert claims');
select tests.throws($q$ update public.payment_claims set status = 'approved' $q$, '42501', 'student cannot update claims');
select tests.throws($q$ insert into public.cash_handoffs (payment_id, token_hash, amount, created_by, expires_at)
  values ((tests.pay('p1','a2')).id, 't', 1, '00000000-0000-0000-0000-0000000000a2', now()) $q$,
  '42501', 'student cannot insert cash hand-offs');
select tests.throws($q$ update public.cash_handoffs set consumed_at = now() $q$, '42501', 'student cannot update hand-offs');
select tests.throws($q$ insert into public.custody_transfers (event_id, amount, channel, from_profile_id, token_hash)
  values (tests.event('p1'), 1, 'cash', '00000000-0000-0000-0000-0000000000a2', 't') $q$,
  '42501', 'student cannot insert custody transfers');
select tests.throws($q$ update public.custody_transfers set status = 'completed' $q$, '42501',
  'student cannot update custody transfers');
select tests.as_user('a4');
select tests.throws($q$ update public.payments set status = 'paid' $q$, '42501', 'staff cannot update payments directly');

-- ===========================================================================
-- Payment visibility
-- ===========================================================================
select tests.as_user('a2');
select tests.ok((select count(*) = 1 from public.payments), 'student sees only own payment');
select tests.as_user('a4');
select tests.ok((select count(*) = 3 from public.payments), 'assigned staff sees the event''s payments');
select tests.as_user('a5');
select tests.ok((select count(*) = 0 from public.payments), 'unassigned staff sees no payments');

-- ===========================================================================
-- Storage: receipts bucket
-- ===========================================================================
select tests.as_user('a2');
select tests.ok(tests.affected(format($q$ insert into storage.objects (bucket_id, name)
  values ('receipts', '%s/%s/dekont.pdf') $q$, '00000000-0000-0000-0000-0000000000a2', tests.reg('p1','a2'))) = 1,
  'student uploads a receipt into own folder for own unpaid registration');
select tests.throws(format($q$ insert into storage.objects (bucket_id, name)
  values ('receipts', '%s/%s/x.pdf') $q$, '00000000-0000-0000-0000-0000000000a3', tests.reg('p1','a3')),
  '42501', 'student cannot upload into another user''s folder');
select tests.throws(format($q$ insert into storage.objects (bucket_id, name)
  values ('receipts', '%s/%s/x.pdf') $q$, '00000000-0000-0000-0000-0000000000a2', tests.reg('p1','a3')),
  '42501', 'student cannot upload for another user''s registration from own folder');
select tests.throws(format($q$ insert into storage.objects (bucket_id, name)
  values ('receipts', '%s/%s/x.pdf') $q$, '00000000-0000-0000-0000-0000000000a2', tests.reg('f1','a2')),
  '42501', 'student cannot upload for a registration without a payment');
select tests.throws(format($q$ insert into storage.objects (bucket_id, name)
  values ('receipts', '%s/x.pdf') $q$, '00000000-0000-0000-0000-0000000000a2'),
  '42501', 'student cannot upload outside <uid>/<registration>/');
select tests.ok(tests.affected($q$ update storage.objects set name = name || '2' where bucket_id = 'receipts' $q$) = 0,
  'student cannot rename (update) a receipt');
select tests.ok(tests.affected($q$ delete from storage.objects where bucket_id = 'receipts' $q$) = 0,
  'student cannot delete a receipt');
select tests.ok((select count(*) = 1 from storage.objects where bucket_id = 'receipts'), 'student reads own receipt');
select tests.as_user('a3');
select tests.ok((select count(*) = 0 from storage.objects where bucket_id = 'receipts'),
  'another student cannot read the receipt');
select tests.as_user('a4');
select tests.ok((select count(*) = 0 from storage.objects where bucket_id = 'receipts'), 'staff cannot read receipts');
select tests.throws($q$ insert into storage.objects (bucket_id, name) values ('public-assets', 'x.png') $q$,
  '42501', 'staff cannot upload public assets');
select tests.as_user('a1');
select tests.ok((select count(*) = 1 from storage.objects where bucket_id = 'receipts'), 'admin reads receipts');
select tests.ok(tests.affected($q$ insert into storage.objects (bucket_id, name) values ('public-assets', 'team/a.png') $q$) = 1,
  'admin uploads public assets');

-- ===========================================================================
-- submit / cancel / review payment claims
-- ===========================================================================
select tests.as_user('a3');
select tests.throws(format($q$ select public.submit_payment_claim(%L, %L, 'd.pdf', 'application/pdf', '{}',
  true, true, true, 'strong', 'pdf-text') $q$, tests.reg('p1','a2'),
  '00000000-0000-0000-0000-0000000000a3/' || tests.reg('p1','a2') || '/d.pdf'),
  'FORBIDDEN', 'a student cannot submit a claim for another student''s registration');

select tests.as_user('a2');
select tests.throws(format($q$ select public.submit_payment_claim(%L, %L, 'd.pdf', 'application/pdf', '{}',
  true, true, true, 'strong', 'pdf-text') $q$, tests.reg('p1','a2'),
  '00000000-0000-0000-0000-0000000000a3/' || tests.reg('p1','a2') || '/d.pdf'),
  'INVALID_INPUT', 'receipt path must start with <uid>/<registration_id>/');
select tests.throws(format($q$ select public.submit_payment_claim(%L, %L, 'd.exe', 'application/x-msdownload', '{}',
  true, true, true, 'strong', 'pdf-text') $q$, tests.reg('p1','a2'),
  '00000000-0000-0000-0000-0000000000a2/' || tests.reg('p1','a2') || '/d.exe'),
  'INVALID_INPUT', 'receipt mime type is checked');
select tests.throws(format($q$ select public.submit_payment_claim(%L, %L, 'd.pdf', 'application/pdf', '{}',
  false, false, false, 'weak', 'ocr') $q$, tests.reg('f1','a2'),
  '00000000-0000-0000-0000-0000000000a2/' || tests.reg('f1','a2') || '/d.pdf'),
  'NOT_FOUND', 'no claim on a registration without a payment');

select tests.ok((select status = 'awaiting_review' from public.submit_payment_claim(
  tests.reg('p1','a2'), '00000000-0000-0000-0000-0000000000a2/' || tests.reg('p1','a2') || '/dekont.pdf',
  'dekont.pdf', 'application/pdf', '{"code":"ABN","amount":150}', true, true, true, 'strong', 'pdf-text')),
  'owner submits a claim');
select tests.ok((select (p).status = 'claimed' and (p).method = 'transfer' and (p).amount_paid = 0
                   from tests.pay('p1','a2') p),
  'a strong OCR match still leaves the payment claimed, never paid');
select tests.ok(tests.audits('payment.claim_submit') = 1, 'claim submit is audited');
select tests.throws(format($q$ select public.submit_payment_claim(%L, %L, 'd.pdf', 'application/pdf', '{}',
  true, true, true, 'strong', 'pdf-text') $q$, tests.reg('p1','a2'),
  '00000000-0000-0000-0000-0000000000a2/' || tests.reg('p1','a2') || '/d2.pdf'),
  'CLAIM_OPEN', 'a second claim while one is open');
select tests.throws(format($q$ insert into storage.objects (bucket_id, name) values ('receipts', '%s/%s/again.pdf') $q$,
  '00000000-0000-0000-0000-0000000000a2', tests.reg('p1','a2')),
  '42501', 'no direct upload while the claim is under review');
select tests.throws(format('select public.cancel_registration(%L)', tests.reg('p1','a2')),
  'PAYMENT_LOCKED', 'student cannot cancel a registration with a claim under review');
select tests.ok((select count(*) = 1 from public.payment_claims), 'student sees own claim');

select tests.as_user('a3');
select tests.ok((select count(*) = 0 from public.payment_claims), 'another student sees no claims');
select tests.throws(format('select public.cancel_payment_claim(%L)', (select id from public.payment_claims limit 1)),
  'NOT_FOUND', 'another student cannot even find the claim');
select tests.as_user('a4');
select tests.ok((select count(*) = 0 from public.payment_claims), 'staff do not see claims (receipts)');

-- owner cancels, payment back to pending; then resubmits
reset role;
create temp table claim_ids (n integer, id uuid);
grant all on claim_ids to authenticated;
insert into claim_ids select 1, id from public.payment_claims;
set local role authenticated;
select tests.as_user('a3');
select tests.throws($q$ select public.cancel_payment_claim((select id from claim_ids where n = 1)) $q$,
  'FORBIDDEN', 'only the submitter can cancel a claim');
select tests.as_user('a2');
select tests.ok((select status = 'cancelled' from public.cancel_payment_claim((select id from claim_ids where n = 1))),
  'submitter cancels the claim');
select tests.ok((tests.pay('p1','a2')).status = 'pending', 'cancelling the claim sets the payment back to pending');
select tests.ok((select status = 'cancelled' from public.cancel_payment_claim((select id from claim_ids where n = 1))),
  'repeat cancel returns the cancelled claim');
insert into claim_ids select 2, id from public.submit_payment_claim(
  tests.reg('p1','a2'), '00000000-0000-0000-0000-0000000000a2/' || tests.reg('p1','a2') || '/dekont.pdf',
  'dekont.pdf', 'image/png', '{}', false, true, false, 'partial', 'ocr');

-- review
select tests.throws($q$ select public.review_payment_claim((select id from claim_ids where n = 2), true, '', true) $q$,
  'FORBIDDEN', 'student cannot review a claim');
select tests.as_user('a4');
select tests.throws($q$ select public.review_payment_claim((select id from claim_ids where n = 2), true, '', true) $q$,
  'FORBIDDEN', 'staff cannot review a claim');
select tests.as_user('a1');
select tests.throws($q$ select public.review_payment_claim((select id from claim_ids where n = 2), true, '', false) $q$,
  'DISCLAIMER_REQUIRED', 'approval without the disclaimer acknowledgement');
select tests.throws($q$ select public.review_payment_claim((select id from claim_ids where n = 2), false, '  ', false) $q$,
  'NOTE_REQUIRED', 'rejection without a note');
select tests.ok((select status = 'rejected' and review_note = 'Tutar eksik' and reviewed_by = '00000000-0000-0000-0000-0000000000a1'
                   from public.review_payment_claim((select id from claim_ids where n = 2), false, ' Tutar eksik ', false)),
  'admin rejects with a note');
select tests.ok((select (p).status = 'rejected' and (p).note = 'Tutar eksik' from tests.pay('p1','a2') p),
  'rejection copies the note to the payment');
select tests.throws($q$ select public.review_payment_claim((select id from claim_ids where n = 2), true, '', true) $q$,
  'ALREADY_REVIEWED', 'a reviewed claim cannot be reviewed again');

select tests.as_user('a2');
insert into claim_ids select 3, id from public.submit_payment_claim(
  tests.reg('p1','a2'), '00000000-0000-0000-0000-0000000000a2/' || tests.reg('p1','a2') || '/dekont2.pdf',
  'dekont2.pdf', 'application/pdf', '{}', true, true, true, 'strong', 'pdf-text');
select tests.ok(true, 'student can submit again after a rejection');
select tests.as_user('a1');
select tests.ok((select status = 'approved' and disclaimer_ack
                   from public.review_payment_claim((select id from claim_ids where n = 3), true, '', true)),
  'admin approves with the disclaimer acknowledged');
select tests.ok((select (p).status = 'paid' and (p).amount_paid = 150 and (p).custodian_id = '00000000-0000-0000-0000-0000000000a1'
                   from tests.pay('p1','a2') p),
  'approval marks the payment paid, amount_paid = amount_due, custodian = reviewer');
select tests.ok(tests.audits('payment.claim_review') = 2, 'reviews are audited');
reset role;
select tests.ok(public.registration_fee_cleared(tests.reg('p1','a2')), 'a paid payment clears the fee');
set local role authenticated;

select tests.as_user('a2');
select tests.throws(format($q$ insert into storage.objects (bucket_id, name) values ('receipts', '%s/%s/late.pdf') $q$,
  '00000000-0000-0000-0000-0000000000a2', tests.reg('p1','a2')),
  '42501', 'no direct upload into own folder for a paid registration');
select tests.throws(format('select public.cancel_registration(%L)', tests.reg('p1','a2')),
  'PAYMENT_LOCKED', 'student cannot cancel a paid registration');
select tests.throws(format('select public.create_cash_handoff(%L, %L)', tests.reg('p1','a2'), 'tok-paid'),
  'ALREADY_PAID', 'no cash hand-off for a paid registration');

-- ===========================================================================
-- Cash hand-off
-- ===========================================================================
select tests.as_user('a2');
select tests.throws(format('select public.create_cash_handoff(%L, %L)', tests.reg('p1','a3'), 'tok-x'),
  'FORBIDDEN', 'a student cannot create a hand-off for someone else');
select tests.as_user('a3');
select tests.ok((select amount = 150 and expires_at between now() + interval '14 minutes' and now() + interval '16 minutes'
                   from public.create_cash_handoff(tests.reg('p1','a3'), 'tok-s2')),
  'owner creates a cash hand-off for the open amount, valid 15 minutes');
select tests.ok(tests.audits('cash.handoff_create') = 1, 'hand-off creation is audited');

select tests.as_user('a5');
select tests.throws($q$ select public.accept_cash_handoff('tok-s2') $q$, 'FORBIDDEN',
  'staff not assigned to the event cannot accept cash');
select tests.as_user('a2');
select tests.throws($q$ select public.accept_cash_handoff('tok-s2') $q$, 'FORBIDDEN', 'a student cannot accept cash');
select tests.as_user('a4');
select tests.ok((select r->>'payment_status' = 'paid' and r->>'registration_no' is not null
                   and (r->>'amount_paid')::numeric = 150 and r->>'payment_method' = 'cash'
                   from public.accept_cash_handoff('tok-s2') r),
  'assigned staff accepts cash; returns the participant row');
select tests.ok((select (p).custodian_id = '00000000-0000-0000-0000-0000000000a4' from tests.pay('p1','a3') p),
  'the accepting staff member holds the cash');
select tests.throws($q$ select public.accept_cash_handoff('tok-s2') $q$, 'TOKEN_USED', 'a hand-off cannot be accepted twice');
select tests.throws($q$ select public.accept_cash_handoff('nope') $q$, 'NOT_FOUND', 'unknown hand-off token');

select tests.as_user('a6');
select public.create_cash_handoff(tests.reg('p1','a6'), 'tok-s3');
reset role;
update public.cash_handoffs set expires_at = now() - interval '1 second' where token_hash = 'tok-s3';
set local role authenticated;
select tests.as_user('a4');
select tests.throws($q$ select public.accept_cash_handoff('tok-s3') $q$, 'TOKEN_EXPIRED', 'an expired hand-off is refused');
select tests.ok((tests.pay('p1','a6')).status = 'pending', 'the expired hand-off left the payment pending');
select tests.throws($q$ select public.record_checkin(tests.event('p1'), 'h-s3-p1', null, null) $q$,
  'FEE_NOT_CLEARED', 'check-in refuses a registration whose fee is pending');
select tests.ok((select r->>'duplicate' = 'false' from public.record_checkin(tests.event('p1'), 'h-s2-p1', null, null) r),
  'check-in accepts a registration paid in cash');

-- ===========================================================================
-- Participants: view (RLS) and staff function
-- ===========================================================================
select tests.as_user('a2');
select tests.ok((select count(*) = 2 and bool_and(profile_id = '00000000-0000-0000-0000-0000000000a2')
                          and min(full_name) = 'Öğrenci Bir' and min(phone) = '5550001'
                   from public.event_participants),
  'student sees only own rows (p1 and f1) in event_participants');
select tests.throws(format('select * from public.event_participants_staff(%L)', tests.event('p1')),
  'FORBIDDEN', 'a student cannot call event_participants_staff');
select tests.as_user('a1');
select tests.ok((select count(*) = 3 and count(full_name) = 3 from public.event_participants
                  where event_id = tests.event('p1')),
  'admin sees every participant of the event, with names');
select tests.as_user('a4');
select tests.ok((select count(*) = 3 and count(full_name) = 0 from public.event_participants
                  where event_id = tests.event('p1')),
  'staff see participant rows in the view but no profile data (profiles RLS)');
select tests.ok((select count(*) = 3 and count(full_name) = 3 from public.event_participants_staff(tests.event('p1'))),
  'event_participants_staff returns names for assigned staff');
select tests.as_user('a5');
select tests.throws(format('select * from public.event_participants_staff(%L)', tests.event('p1')),
  'FORBIDDEN', 'event_participants_staff fails for unassigned staff');
select tests.ok((select count(*) = 0 from public.event_participants), 'unassigned staff see no participants');

-- ===========================================================================
-- Custody
-- ===========================================================================
select tests.as_user('a5');
select tests.throws(format($q$ select public.create_custody_transfer(%L, 150, 'cash', '', 'ct-b') $q$, tests.event('p1')),
  'FORBIDDEN', 'unassigned staff cannot create custody transfers');
select tests.as_user('a4');
select tests.throws(format($q$ select public.create_custody_transfer(%L, 150, 'coins', '', 'ct-x') $q$, tests.event('p1')),
  'INVALID_INPUT', 'custody channel is checked');
select tests.throws(format($q$ select public.create_custody_transfer(%L, 0, 'cash', '', 'ct-x') $q$, tests.event('p1')),
  'INVALID_INPUT', 'custody amount must be positive');
select tests.ok((select status = 'pending' and from_profile_id = '00000000-0000-0000-0000-0000000000a4'
                   from public.create_custody_transfer(tests.event('p1'), 150, 'cash', 'Teslim', 'ct-1')),
  'assigned staff creates a custody transfer');
select tests.throws($q$ select public.complete_custody_transfer('ct-1') $q$, 'SAME_PERSON', 'custody to self fails');
select tests.as_user('a5');
select tests.throws($q$ select public.complete_custody_transfer('ct-1') $q$, 'FORBIDDEN',
  'unassigned staff cannot receive custody');
select tests.as_user('a1');
select tests.ok((select status = 'completed' and to_profile_id = '00000000-0000-0000-0000-0000000000a1'
                   from public.complete_custody_transfer('ct-1')),
  'admin completes the custody transfer');
select tests.ok((select (p).custodian_id = '00000000-0000-0000-0000-0000000000a1' from tests.pay('p1','a3') p),
  'completing custody moves the sender''s payments to the receiver');
select tests.throws($q$ select public.complete_custody_transfer('ct-1') $q$, 'TOKEN_USED',
  'a custody transfer cannot be completed twice');
select tests.ok((select count(*) = 1 and sum(amount) = 300 and sum(payment_count) = 2
                   and min(full_name) = 'Admin'
                   from public.event_custody_holdings(tests.event('p1'))),
  'holdings: admin holds 300 from 2 payments');
select tests.as_user('a2');
select tests.throws(format('select * from public.event_custody_holdings(%L)', tests.event('p1')),
  'FORBIDDEN', 'a student cannot read custody holdings');
select tests.as_user('a4');
select tests.ok((select count(*) = 1 from public.custody_transfers), 'sender sees the custody transfer');
select tests.ok((select count(*) = 2 from public.cash_handoffs), 'assigned staff see the event''s hand-offs');

-- ===========================================================================
-- Fee lock
-- ===========================================================================
select tests.as_user('a1');
select tests.throws(format($q$ select public.admin_save_event(%L, jsonb_build_object('fee_amount', 200,
  'days', (select jsonb_agg(jsonb_build_object('id', id, 'day_date', day_date)) from public.event_days
            where event_id = %L))) $q$, tests.event('p1'), tests.event('p1')),
  'FEE_LOCKED', 'changing the fee of an event with registrations');
select tests.throws(format($q$ update public.events set fee_amount = 10 where id = %L $q$, tests.event('f1')),
  'FEE_LOCKED', 'a free event with registrations cannot start charging either');
select tests.ok(public.admin_save_event(tests.event('p1'), jsonb_build_object('title', 'Ücretli (güncel)', 'fee_amount', 150,
  'days', (select jsonb_agg(jsonb_build_object('id', id, 'day_date', day_date)) from public.event_days
            where event_id = tests.event('p1')),
  'check_cards', (select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'sort_order', sort_order))
                    from public.event_check_cards where event_id = tests.event('p1')))) = tests.event('p1'),
  'saving with the same fee still works');
select tests.ok(tests.affected(format($q$ update public.events set fee_amount = 75 where id = %L $q$, tests.event('x1'))) = 1,
  'an event without registrations can change its fee');

-- ===========================================================================
-- Admin cancellation and refunds
-- ===========================================================================
select tests.as_user('a1');
select tests.ok((select status = 'cancelled' from public.cancel_registration(tests.reg('p1','a2'))),
  'admin cancels a paid registration');
select tests.ok((select (p).refund_status = 'pending' and (p).status = 'paid' from tests.pay('p1','a2') p),
  'the paid payment is now refund pending');
select tests.throws(format('select public.mark_payment_refunded(%L, %L)', (tests.pay('p1','a2')).id, ''),
  'NOTE_REQUIRED', 'refund needs a note');
select tests.as_user('a2');
select tests.throws(format('select public.mark_payment_refunded(%L, %L)', (tests.pay('p1','a2')).id, 'x'),
  'FORBIDDEN', 'a student cannot mark a refund');
select tests.as_user('a1');
select tests.ok((select refund_status = 'refunded' and refund_note = 'IBAN''a iade edildi'
                   from public.mark_payment_refunded((tests.pay('p1','a2')).id, 'IBAN''a iade edildi')),
  'admin marks the payment refunded');
select tests.ok(tests.audits('payment.refund') = 1, 'refund is audited');
select tests.ok((select sum(amount) = 150 and sum(payment_count) = 1 from public.event_custody_holdings(tests.event('p1'))),
  'custody holdings exclude refunded money');
select tests.throws(format('select public.mark_payment_refunded(%L, %L)', (tests.pay('p1','a3')).id, 'x'),
  'INVALID_INPUT', 'no refund on a payment without a pending refund');

-- open claim is cancelled when an admin cancels the registration
select tests.as_user('a6');
select public.submit_payment_claim(tests.reg('p1','a6'),
  '00000000-0000-0000-0000-0000000000a6/' || tests.reg('p1','a6') || '/d.pdf', 'd.pdf', 'application/pdf', '{}',
  false, false, false, 'weak', 'empty');
select tests.as_user('a1');
select public.cancel_registration(tests.reg('p1','a6'));
reset role;
select tests.ok((select count(*) = 1 from public.payment_claims c join public.payments p on p.id = c.payment_id
                  where p.registration_id = tests.reg('p1','a6') and c.status = 'cancelled'),
  'cancelling a registration cancels its open claim');
select tests.ok((select (p).status = 'pending' and (p).refund_status = 'none' from tests.pay('p1','a6') p),
  'no refund is started when nothing was paid');
set local role authenticated;

-- waive: student 3 registers again, admin waives, student may cancel
select tests.as_user('a6');
select public.register_for_event(tests.event('p1'), array(select id from public.event_days where event_id = tests.event('p1')),
  '{}', '{}', 'h-s3-p1b', 'enc', 'EMS-CCCCC3');
select tests.throws(format('select public.waive_payment(%L, %L)', (tests.pay('p1','a6')).id, 'x'),
  'FORBIDDEN', 'a student cannot waive a fee');
select tests.as_user('a1');
select tests.ok((select status = 'waived' and note = 'Burslu'
                   from public.waive_payment((tests.pay('p1','a6')).id, 'Burslu')), 'admin waives a fee');
select tests.ok(tests.audits('payment.waive') = 1, 'waiver is audited');
select tests.throws(format('select public.waive_payment(%L, %L)', (tests.pay('p1','a3')).id, 'x'),
  'ALREADY_PAID', 'a paid payment cannot be waived');
reset role;
select tests.ok(public.registration_fee_cleared(tests.reg('p1','a6')), 'a waived payment clears the fee');
set local role authenticated;
select tests.as_user('a6');
select tests.ok((select status = 'cancelled' from public.cancel_registration(tests.reg('p1','a6'))),
  'a student can cancel a waived registration with nothing paid');

-- ===========================================================================
-- Event deletion
-- ===========================================================================
select tests.as_user('a2');
select tests.throws(format('select public.admin_delete_event(%L)', tests.event('x1')), 'FORBIDDEN',
  'a student cannot delete events');
select tests.as_user('a1');
select tests.throws(format('select public.admin_delete_event(%L)', tests.event('p1')), 'HAS_PAYMENTS',
  'an event with collected money cannot be deleted');
select public.admin_delete_event(tests.event('x1'));
select tests.ok(tests.event('x1') is null and tests.audits('event.delete') = 1, 'admin deletes an event without payments');

delete from public.event_staff_assignments where profile_id = '00000000-0000-0000-0000-0000000000a4';
select tests.ok(tests.audits('staff.unassign') = 1, 'removing staff writes a staff.unassign audit row');

-- ===========================================================================
-- Sponsors and team
-- ===========================================================================
reset role;
insert into public.sponsors (name, url, sort_order, active) values
  ('Aktif Sponsor', 'https://example.com', 0, true), ('Pasif Sponsor', null, 1, false);
insert into public.team_members (name, role_title, active) values ('Aktif Üye', 'Medya', true), ('Pasif Üye', 'x', false);
select tests.ok(tests.audits('sponsor.insert') - (select count(*)::integer from public.sponsors where name not like '%Sponsor') = 2 and tests.audits('team_member.insert') = 2,
  'sponsor and team member inserts are audited');

set local role anon;
select set_config('request.jwt.claim.sub', '', true);
select tests.ok((select count(*) = 1 and min(name) = 'Aktif Sponsor' from public.sponsors where name like '%Sponsor'),
  'anon sees only active sponsors');
select tests.ok((select count(*) = 1 from public.team_members where name like '%Üye'), 'anon sees only active team members');
select tests.throws($q$ insert into public.sponsors (name) values ('x') $q$, '42501', 'anon cannot insert sponsors');
select tests.ok((select count(*) = 2 from storage.objects where bucket_id = 'public-assets'), 'anon reads public assets');
select tests.ok((select count(*) = 0 from storage.objects where bucket_id = 'receipts'), 'anon reads no receipts');
select tests.throws($q$ insert into storage.objects (bucket_id, name) values ('public-assets', 'y.png') $q$,
  '42501', 'anon cannot upload public assets');

reset role;
set local role authenticated;
select tests.as_user('a2');
select tests.ok((select count(*) = 1 from public.sponsors where name like '%Sponsor'), 'student sees only active sponsors');
select tests.throws($q$ insert into public.sponsors (name) values ('x') $q$, '42501', 'student cannot insert sponsors');
select tests.ok(tests.affected($q$ update public.sponsors set name = 'hack' $q$) = 0, 'student cannot update sponsors');
select tests.throws($q$ insert into public.team_members (name) values ('x') $q$, '42501', 'student cannot insert team members');

select tests.as_user('a1');
select tests.ok((select count(*) = 2 from public.sponsors where name like '%Sponsor'), 'admin sees inactive sponsors too');
select tests.ok(tests.affected($q$ update public.sponsors set blurb = 'Yeni' where name = 'Aktif Sponsor' $q$) = 1,
  'admin updates a sponsor');
select tests.ok((select metadata->'changed' = '["blurb"]'::jsonb and metadata->>'name' = 'Aktif Sponsor'
                   and actor_id = '00000000-0000-0000-0000-0000000000a1'
                   from public.audit_logs where action = 'sponsor.update'),
  'sponsor.update audit lists the changed column and the admin as actor');
select tests.throws($q$ insert into public.sponsors (name, url) values ('Kötü', 'javascript:alert(1)') $q$,
  '23514', 'sponsor url must be http(s)');
select tests.ok(tests.affected($q$ delete from public.sponsors where name = 'Pasif Sponsor' $q$) = 1, 'admin deletes a sponsor');
select tests.ok(tests.audits('sponsor.delete') = 1, 'sponsor delete is audited');
insert into public.team_openings (id, title) values ('00000000-0000-0000-0000-00000000f001', 'Medya ekibi');
select tests.ok(tests.audits('team_opening.insert') = 1, 'team opening insert is audited');

select tests.as_user('a2');
insert into public.team_applications (opening_id, profile_id, note)
values ('00000000-0000-0000-0000-00000000f001', '00000000-0000-0000-0000-0000000000a2', 'özel not');
select tests.as_user('a1');
update public.team_applications set status = 'accepted';
select tests.ok(
  (select count(*) = 1 from public.audit_logs where action = 'team_application.insert'
     and actor_id = '00000000-0000-0000-0000-0000000000a2' and not (metadata::text like '%özel not%'))
  and (select metadata->>'status' = 'accepted' from public.audit_logs where action = 'team_application.update'),
  'team application insert/update audited without the applicant''s text');

-- ===========================================================================
-- Function privileges
-- ===========================================================================
set local role anon;
select set_config('request.jwt.claim.sub', '', true);
select tests.throws($q$ select public.submit_payment_claim(gen_random_uuid(), 'a', 'b', 'application/pdf', '{}',
  true, true, true, 'strong', 'ocr') $q$, '42501', 'anon cannot execute submit_payment_claim');
select tests.throws($q$ select public.accept_cash_handoff('x') $q$, '42501', 'anon cannot execute accept_cash_handoff');
select tests.throws($q$ select * from public.payments $q$, '42501', 'anon cannot read payments');
select tests.throws($q$ select * from public.event_participants $q$, '42501', 'anon cannot read event_participants');

reset role;
select tests.ok(
  (select array_agg(p.proname::text order by p.proname)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute'))
  = array['current_role', 'event_seat_counts', 'is_admin', 'is_event_staff', 'is_staff'],
  'anon can execute no payment function (only event_seat_counts and the role helpers)');
select tests.ok(
  (select array_agg(p.proname::text order by p.proname)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and has_function_privilege('authenticated', p.oid, 'execute'))
  = array['accept_cash_handoff', 'admin_delete_event', 'admin_save_event', 'admin_set_user_role',
          'cancel_payment_claim', 'cancel_registration', 'complete_custody_transfer', 'create_cash_handoff',
          'create_custody_transfer', 'current_role', 'event_custody_holdings', 'event_participants_staff',
          'event_seat_counts', 'is_admin', 'is_event_staff', 'is_staff', 'log_audit', 'mark_payment_refunded',
          'receipt_upload_allowed', 'record_checkin', 'register_for_event', 'review_payment_claim',
          'submit_payment_claim', 'waive_payment'],
  'authenticated can execute only the listed RPCs and helpers (no internal or trigger functions)');
select tests.ok(
  (select bool_and(p.prosecdef and p.proconfig @> array['search_path=public'])
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('accept_cash_handoff', 'admin_delete_event', 'cancel_payment_claim',
      'complete_custody_transfer', 'create_cash_handoff', 'create_custody_transfer', 'event_custody_holdings',
      'event_participants_staff', 'mark_payment_refunded', 'receipt_upload_allowed', 'review_payment_claim',
      'submit_payment_claim', 'waive_payment', 'cancel_registration', 'registration_fee_cleared')),
  'every new RPC is security definer with search_path = public');
select tests.ok(
  (select bool_and(c.relrowsecurity) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname in ('payments', 'payment_claims', 'cash_handoffs', 'custody_transfers',
                                                 'sponsors', 'team_members')),
  'RLS is enabled on every new table');
select tests.ok(
  (select bool_and(x) from (select unnest(reloptions) = 'security_invoker=true' as x from pg_class
     where relname = 'event_participants') s),
  'event_participants is a security_invoker view');

\echo 'ALL TESTS PASSED'
rollback;
