-- Tests for migration 015 (WAIT-01 bekleme listesi: sıra, terfi, eşzamanlılık, süre dolumu, ücretli zincir).
--
-- Run against a LOCAL database with all migrations applied (scripts/db-test.sh does this).
-- Everything runs in one transaction and is rolled back. A real two-session
-- concurrency check lives in tests/waitlist/concurrency.sh.

\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = notice;
\o /dev/null

begin;

create schema tests;
grant usage on schema tests to authenticated, anon, service_role;

create function tests.ok(p_cond boolean, p_desc text) returns void
language plpgsql as $$
begin
  if p_cond is distinct from true then
    raise exception 'FAILED: %', p_desc;
  end if;
  raise notice 'ok - %', p_desc;
end $$;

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

create function tests.uid(p_user text) returns uuid
language sql immutable as $$ select ('00000000-0000-0000-0000-0000000000' || p_user)::uuid $$;

create function tests.event(p_slug text) returns uuid
language sql stable security definer as $$ select id from public.events where slug = p_slug $$;

create function tests.days(p_slug text) returns uuid[]
language sql stable security definer as $$
  select array(select id from public.event_days where event_id = tests.event(p_slug)) $$;

create function tests.reg(p_slug text, p_user text) returns public.event_registrations
language sql stable security definer as $$
  select r.* from public.event_registrations r
   where r.event_id = tests.event(p_slug) and r.profile_id = tests.uid(p_user)
   order by r.registered_at desc, r.cancelled_at nulls first limit 1 $$;

create function tests.active(p_slug text) returns integer
language sql stable security definer as $$
  select count(*)::integer from public.event_registrations
   where event_id = tests.event(p_slug) and status <> 'cancelled' $$;

create function tests.wl(p_slug text, p_user text) returns public.event_waitlist
language sql stable security definer as $$
  select * from public.event_waitlist
   where event_id = tests.event(p_slug) and profile_id = tests.uid(p_user)
   order by created_at desc limit 1 $$;

create function tests.outbox(p_kind text, p_user text, p_status text default null) returns integer
language sql stable security definer as $$
  select count(*)::integer from public.notification_outbox
   where kind = p_kind and profile_id = tests.uid(p_user) and (p_status is null or status = p_status) $$;

create function tests.as_user(p_user text) returns void
language sql as $$ select set_config('request.jwt.claim.sub', tests.uid(p_user)::text, true) $$;

create function tests.join(p_slug text, p_user text) returns jsonb
language plpgsql as $$
begin
  perform tests.as_user(p_user);
  return public.join_waitlist(tests.event(p_slug), tests.days(p_slug));
end $$;

-- Registers p_user through the real RPC (as that user). Manual codes must match
-- ^EMS-[A-HJ-NP-Z2-9]{6}$: md5 is hex, so 0/1 are mapped away.
create function tests.register(p_slug text, p_user text) returns void
language plpgsql as $$
begin
  perform tests.as_user(p_user);
  perform public.register_for_event(tests.event(p_slug), tests.days(p_slug), '{}', '{}',
    'h-' || p_user || '-' || p_slug, 'enc',
    'EMS-' || translate(upper(substr(md5(p_user || p_slug), 1, 6)), '01', 'XY'));
end $$;

grant execute on all functions in schema tests to authenticated, anon, service_role;

-- ---------------------------------------------------------------------------
-- Fixtures: b1 admin, b2 staff, c1..c8 students
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  (tests.uid('b1'), 'admin@test.local', '{"full_name":"Admin"}'),
  (tests.uid('b2'), 'staff@test.local', '{"full_name":"Görevli"}'),
  (tests.uid('c1'), 'c1@test.local', '{"full_name":"Öğrenci 1"}'),
  (tests.uid('c2'), 'c2@test.local', '{"full_name":"Öğrenci 2"}'),
  (tests.uid('c3'), 'c3@test.local', '{"full_name":"Öğrenci 3"}'),
  (tests.uid('c4'), 'c4@test.local', '{"full_name":"Öğrenci 4"}'),
  (tests.uid('c5'), 'c5@test.local', '{"full_name":"Öğrenci 5"}'),
  (tests.uid('c6'), 'c6@test.local', '{"full_name":"Öğrenci 6"}'),
  (tests.uid('c7'), 'c7@test.local', '{"full_name":"Öğrenci 7"}'),
  (tests.uid('c8'), 'c8@test.local', '{"full_name":"Öğrenci 8"}');
update public.profiles set role = 'admin' where id = tests.uid('b1');
update public.profiles set role = 'staff' where id = tests.uid('b2');

set local role authenticated;
select tests.as_user('b1');
-- Free event, 2 seats
select public.admin_save_event(null, jsonb_build_object(
  'slug', 'w1', 'title', 'Kahve Buluşması', 'status', 'registration_open', 'capacity', 2,
  'starts_at', now() + interval '10 days', 'ends_at', now() + interval '10 days 2 hours',
  'days', jsonb_build_array(jsonb_build_object('day_date', (current_date + 10)::text))));
-- Paid event, 1 seat
select public.admin_save_event(null, jsonb_build_object(
  'slug', 'wp', 'title', 'Kapadokya Gezisi', 'status', 'registration_open', 'capacity', 1,
  'starts_at', now() + interval '10 days', 'ends_at', now() + interval '10 days 8 hours',
  'registration_deadline', now() + interval '5 days', 'fee_amount', 200, 'payment_iban', 'TR00 0000',
  'registration_prefix', 'KPD',
  'days', jsonb_build_array(jsonb_build_object('day_date', (current_date + 10)::text))));
-- Free event for expiry, 1 seat
select public.admin_save_event(null, jsonb_build_object(
  'slug', 'we', 'title', 'Söyleşi', 'status', 'registration_open', 'capacity', 1,
  'starts_at', now() + interval '3 days', 'ends_at', now() + interval '3 days 2 hours',
  'days', jsonb_build_array(jsonb_build_object('day_date', (current_date + 3)::text))));

-- ===========================================================================
-- Joining
-- ===========================================================================
select tests.throws($q$ select tests.join('w1', 'c3') $q$, 'SEATS_AVAILABLE',
  'cannot join the waitlist while seats are free');

select tests.register('w1', 'c1');
select tests.register('w1', 'c2');

select tests.ok((tests.join('w1', 'c3'))->>'position' = '1', 'first in line gets position 1');
select tests.ok((tests.join('w1', 'c4'))->>'position' = '2', 'second in line gets position 2');
select tests.ok((tests.join('w1', 'c5'))->>'position' = '3', 'third in line gets position 3');
select tests.ok((tests.join('w1', 'c4'))->>'position' = '2', 'joining twice is idempotent (same position)');
select tests.throws($q$ select tests.join('w1', 'c1') $q$, 'ALREADY_REGISTERED',
  'a registered student cannot join the waitlist');
select tests.throws($q$ select tests.join('w1', 'b2') $q$, 'FORBIDDEN', 'staff cannot join a waitlist');
select tests.throws($q$ select tests.join('w1', 'b1') $q$, 'FORBIDDEN', 'an admin cannot join a waitlist');
select tests.as_user('c6');
select tests.throws($q$ select public.join_waitlist(tests.event('w1'), '{}') $q$, 'DAY_REQUIRED',
  'joining needs a day like registering does');
select tests.throws($q$ select public.join_waitlist(gen_random_uuid()) $q$, 'NOT_FOUND', 'unknown event');
select tests.throws($q$ insert into public.event_waitlist (event_id, profile_id) values (tests.event('w1'), auth.uid()) $q$,
  '42501', 'students cannot insert waitlist rows directly');
select tests.throws($q$ update public.event_waitlist set created_at = now() - interval '1 year' $q$,
  '42501', 'students cannot reorder the queue');

-- Visibility
select tests.as_user('c4');
select tests.ok((select count(*) = 1 from public.event_waitlist), 'a student sees only their own waitlist row');
select tests.ok((select queue_position = 2 and waiting_total = 3 from public.my_waitlist(array[tests.event('w1')])),
  'my_waitlist returns the caller''s position and the queue length only');
select tests.as_user('c1');
select tests.ok((select count(*) = 0 from public.my_waitlist(null)), 'my_waitlist never shows other people''s entries');
select tests.as_user('b2');
select tests.ok((select count(*) = 0 from public.event_waitlist), 'staff see no waitlist rows');
select tests.as_user('b1');
select tests.ok((select count(*) = 3 from public.event_waitlist), 'an admin sees every waitlist row');

-- Leaving
select tests.as_user('c4');
select tests.ok((public.leave_waitlist(tests.event('w1')))->>'status' = 'left', 'leave_waitlist leaves the line');
select tests.ok((public.leave_waitlist(tests.event('w1')))->>'status' = 'none', 'leaving twice is harmless');
select tests.as_user('c5');
select tests.ok((select queue_position = 2 from public.my_waitlist(array[tests.event('w1')])),
  'people behind move up when someone leaves');

reset role;
select tests.ok((select count(*) = 0 from public.notification_outbox where kind = 'waitlist_seat_open'),
  'joining or leaving the waitlist sends no e-mail');

-- ===========================================================================
-- Promotion on cancellation (free event)
-- ===========================================================================
set local role authenticated;
select tests.as_user('c1');
select public.cancel_registration((tests.reg('w1', 'c1')).id);
reset role;
select tests.ok((tests.reg('w1', 'c3')).status = 'confirmed', 'a cancellation promotes the first person in line');
select tests.ok((tests.wl('w1', 'c3')).status = 'promoted'
                and (tests.wl('w1', 'c3')).promoted_registration_id = (tests.reg('w1', 'c3')).id,
  'the waitlist row points to the new registration');
select tests.ok(tests.active('w1') = 2, 'the event is full again, never over capacity');
select tests.ok((tests.reg('w1', 'c3')).manual_code ~ '^EMS-[A-HJ-NP-Z2-9]{6}$'
                and (tests.reg('w1', 'c3')).checkin_token_encrypted is null
                and (tests.reg('w1', 'c3')).checkin_token_hash like 'waitlist-pending:%',
  'the promoted registration has a manual code and waits for the app to issue its QR token');
select tests.ok((select count(*) = 1 from public.registration_selections
                  where registration_id = (tests.reg('w1', 'c3')).id and event_day_id is not null),
  'the day chosen when joining is kept');
select tests.ok(tests.outbox('waitlist_seat_open', 'c3', 'pending') = 1
                and tests.outbox('registration_confirmed', 'c3', 'pending') = 0,
  'the promoted person gets exactly one e-mail (waitlist_seat_open), not also registration_confirmed');
select tests.ok((select payload->>'promoted' = 'true' and payload->>'hold_until' is null and priority = 2
                   from public.notification_outbox where kind = 'waitlist_seat_open' and profile_id = tests.uid('c3')),
  'free event: the e-mail says promoted, has no payment deadline and high priority');
select tests.ok((select count(*) = 1 from public.audit_logs
                  where action = 'waitlist.promote' and target_id = (tests.reg('w1', 'c3')).id),
  'promotion is audited');

-- ===========================================================================
-- Two seats free up in one go: two different people, never over capacity
-- ===========================================================================
select tests.join('w1', 'c6');
select tests.join('w1', 'c7');
reset role;
-- queue: c5, c6, c7
-- An admin cancels both seats in one statement (one transaction).
set local role authenticated;
select tests.as_user('b1');
select public.cancel_registration(r.id) from public.event_registrations r
 where r.event_id = tests.event('w1') and r.status <> 'cancelled';
reset role;
select tests.ok(tests.active('w1') = 2, 'two cancellations fill both seats again');
select tests.ok((select count(distinct profile_id) = 2 from public.event_registrations
                  where event_id = tests.event('w1') and status <> 'cancelled'
                    and profile_id in (tests.uid('c5'), tests.uid('c6'), tests.uid('c7'))),
  'two freed seats go to two different people from the line');
select tests.ok((tests.wl('w1', 'c7')).status in ('waiting', 'promoted'), 'nobody is skipped or lost');

-- ===========================================================================
-- Capacity raised
-- ===========================================================================
set local role authenticated;
select tests.as_user('b1');
select public.admin_save_event(tests.event('w1'), jsonb_build_object('capacity', 10,
  'days', (select jsonb_agg(jsonb_build_object('id', id, 'day_date', day_date)) from public.event_days where event_id = tests.event('w1'))));
reset role;
select tests.ok((select count(*) = 0 from public.event_waitlist where event_id = tests.event('w1') and status = 'waiting'),
  'raising capacity promotes everyone still waiting');

-- ===========================================================================
-- Paid chain: promotion, 24 h payment window, release, next person
-- ===========================================================================
select tests.register('wp', 'c1');
select tests.join('wp', 'c2');
select tests.join('wp', 'c3');
set local role authenticated;
select tests.as_user('b1');
select public.cancel_registration((tests.reg('wp', 'c1')).id);
reset role;
select tests.ok((tests.reg('wp', 'c2')).status = 'confirmed'
                and (select status = 'pending' and amount_due = 200 from public.payments
                      where registration_id = (tests.reg('wp', 'c2')).id),
  'paid event: the promoted person gets a registration and a pending payment');
select tests.ok(tests.outbox('payment_due', 'c2', 'pending') = 0 and tests.outbox('waitlist_seat_open', 'c2') = 1,
  'paid event: one e-mail, payment_due is replaced');
select tests.ok((select (payload->>'hold_until')::timestamptz between now() + interval '23 hours 59 minutes' and now() + interval '24 hours 1 minute'
                    and payload #>> '{payment,payment_code}' like 'KPD-%'
                    and (payload #>> '{payment,amount_due}')::numeric = 200
                   from public.notification_outbox where kind = 'waitlist_seat_open' and profile_id = tests.uid('c2')),
  'paid event: the e-mail carries the 24 h deadline and payment details');

set local role service_role;
select tests.ok((public._waitlist_maintenance())->>'released' = '0', 'nothing is released before the window ends');
select set_config('app.clock', (now() + interval '25 hours')::text, true);
select tests.ok((public._waitlist_maintenance())->>'released' = '1', 'an unpaid promoted seat is released after 24 h');
reset role;
select tests.ok((tests.reg('wp', 'c2')).status = 'cancelled' and (tests.wl('wp', 'c2')).end_reason = 'payment_timeout',
  'the unpaid registration is cancelled with reason payment_timeout');
select tests.ok((tests.reg('wp', 'c3')).status = 'confirmed' and tests.active('wp') = 1,
  'the next person is promoted in the same run, still within capacity');
set local role service_role;
select tests.ok((select r->>'released' = '0' and r->>'promoted' = '0' and r->>'expired' = '0'
                   from public._waitlist_maintenance() r),
  'a second run changes nothing (idempotent)');
select set_config('app.clock', '', true);
reset role;


-- ===========================================================================
-- Expiry: registration closed or event started (no e-mail)
-- ===========================================================================
select tests.register('we', 'c1');
select tests.join('we', 'c2');
select tests.join('we', 'c3');
set local role authenticated;
select tests.as_user('b1');
select public.admin_save_event(tests.event('we'), jsonb_build_object('status', 'registration_closed',
  'days', (select jsonb_agg(jsonb_build_object('id', id, 'day_date', day_date)) from public.event_days where event_id = tests.event('we'))));
reset role;
select tests.ok((select count(*) = 2 and bool_and(status = 'expired' and end_reason = 'registration_closed')
                   from public.event_waitlist where event_id = tests.event('we')),
  'closing registration expires everyone waiting');
select tests.ok((select count(*) = 0 from public.notification_outbox where event_id = tests.event('we')
                    and kind = 'waitlist_seat_open'),
  'expiry sends no e-mail');
set local role authenticated;
select tests.as_user('c4');
select tests.throws($q$ select tests.join('we', 'c4') $q$, 'REGISTRATION_CLOSED', 'cannot join when registration is closed');
select tests.as_user('b1');
select public.admin_save_event(tests.event('we'), jsonb_build_object('status', 'registration_open',
  'days', (select jsonb_agg(jsonb_build_object('id', id, 'day_date', day_date)) from public.event_days where event_id = tests.event('we'))));
select tests.join('we', 'c4');
reset role;
set local role service_role;
select set_config('app.clock', (now() + interval '4 days')::text, true);
select tests.ok((public._waitlist_maintenance())->>'expired' = '1', 'the hook expires waiting rows once the event started');
select set_config('app.clock', '', true);
reset role;
select tests.ok((tests.wl('we', 'c4')).end_reason = 'event_started', 'end reason is event_started');

-- ===========================================================================
-- A failed promotion never blocks the cancellation; the hook retries
-- ===========================================================================
create function tests.boom() returns trigger language plpgsql as $$
begin
  if new.profile_id = tests.uid('c6') then raise exception 'simulated crash'; end if;
  return new;
end $$;
reset role;
-- fresh event for this case
set local role authenticated;
select tests.as_user('b1');
select public.admin_save_event(null, jsonb_build_object(
  'slug', 'wc', 'title', 'Atölye', 'status', 'registration_open', 'capacity', 1,
  'starts_at', now() + interval '10 days', 'ends_at', now() + interval '10 days 2 hours',
  'days', jsonb_build_array(jsonb_build_object('day_date', (current_date + 10)::text))));
select tests.register('wc', 'c1');
select tests.join('wc', 'c6');
reset role;
create trigger zz_boom before insert on public.event_registrations for each row execute function tests.boom();
set local role authenticated;
select tests.as_user('c1');
select public.cancel_registration((tests.reg('wc', 'c1')).id);
reset role;
select tests.ok((tests.reg('wc', 'c1')).status = 'cancelled', 'the cancellation itself succeeds when promotion crashes');
select tests.ok((tests.wl('wc', 'c6')).status = 'waiting' and tests.active('wc') = 0
                and not exists (select 1 from public.notification_outbox where event_id = tests.event('wc')
                                 and kind = 'waitlist_seat_open'),
  'a crash halfway leaves no partial promotion (no registration, no e-mail, still waiting)');
drop trigger zz_boom on public.event_registrations;
set local role service_role;
select tests.ok((public._waitlist_maintenance())->>'promoted' = '1', 'the maintenance hook promotes on its next run');
reset role;
select tests.ok((tests.reg('wc', 'c6')).status = 'confirmed', 'the waiting person got the seat');

-- ===========================================================================
-- issue_checkin_token
-- ===========================================================================
set local role authenticated;
select tests.as_user('c7');
select tests.throws(format($q$ select public.issue_checkin_token(%L, 'h-new', 'enc-new') $q$, (tests.reg('wc', 'c6')).id),
  'NOT_FOUND', 'nobody else can issue the token');
select tests.as_user('c6');
select tests.ok(public.issue_checkin_token((tests.reg('wc', 'c6')).id, 'h-c6-wc', 'enc-c6'), 'the owner issues the QR token once');
select tests.ok(not public.issue_checkin_token((tests.reg('wc', 'c6')).id, 'h-c6-wc-2', 'enc-c6-2'),
  'a second issue is refused without changing the token');
reset role;
select tests.ok((tests.reg('wc', 'c6')).checkin_token_hash = 'h-c6-wc', 'the first token stays');
update public.event_registrations set checkin_token_encrypted = null where id = (tests.reg('wc', 'c6')).id;
set local role authenticated;
select tests.as_user('c6');
select tests.throws(format($q$ select public.issue_checkin_token(%L, 'h-x', 'enc-x') $q$, (tests.reg('wc', 'c6')).id),
  'REGISTRATION_CLOSED', 'a token cleared by retention (not a waitlist placeholder) is never re-issued');
reset role;

-- ===========================================================================
-- Grants
-- ===========================================================================
set local role anon;
select tests.throws($q$ select public.join_waitlist(gen_random_uuid()) $q$, '42501', 'anon cannot join');
select tests.throws($q$ select * from public.my_waitlist(null) $q$, '42501', 'anon cannot read positions');
set local role authenticated;
select tests.as_user('c7');
select tests.throws($q$ select public._promote_waitlist(gen_random_uuid()) $q$, '42501', 'students cannot run promotion');
select tests.throws($q$ select public._waitlist_maintenance() $q$, '42501', 'students cannot run the maintenance hook');
reset role;
select tests.ok(
  (select bool_and(p.prosecdef and p.proconfig @> array['search_path=public'])
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('join_waitlist', 'leave_waitlist', 'my_waitlist',
      'issue_checkin_token', '_promote_waitlist', '_waitlist_maintenance')),
  'every waitlist RPC is security definer with search_path = public');

\echo 'ALL TESTS PASSED'
rollback;
