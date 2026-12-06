-- RLS + RPC tests for migrations 006 and 007 (DB-01).
--
-- Run against the LOCAL database created by scripts/db-test.sh, with all
-- migrations applied. Test users are explicitly approved after checking that
-- a public signup starts pending.
--
-- Any failed check raises an exception and stops the run (ON_ERROR_STOP).
-- Each passing check prints "ok - <description>".

\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = notice;

begin;

-- ---------------------------------------------------------------------------
-- Test helpers (schema tests, invoker rights, removed by the rollback)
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

-- Runs p_sql and expects it to fail with message p_expected (an error code
-- such as EVENT_FULL) or SQLSTATE p_expected (such as 42501).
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

-- Runs p_sql (an UPDATE/DELETE) and returns the number of rows it touched.
create function tests.affected(p_sql text) returns integer
language plpgsql as $$
declare n integer;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return n;
end $$;

grant execute on all functions in schema tests to authenticated, anon;

-- ---------------------------------------------------------------------------
-- Fixtures (as the database owner)
-- ---------------------------------------------------------------------------
-- a…01 admin, a…02 student1, a…03 student2, a…04 staff (assigned),
-- a…05 staff (not assigned), a…06 student who tries to sign up as admin
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@test.local',   '{"full_name":"Admin"}'),
  ('00000000-0000-0000-0000-0000000000a2', 's1@test.local',      '{"full_name":"Öğrenci Bir","student_no":"1001"}'),
  ('00000000-0000-0000-0000-0000000000a3', 's2@test.local',      '{"full_name":"Öğrenci İki","student_no":"1002"}'),
  ('00000000-0000-0000-0000-0000000000a4', 'staffa@test.local',  '{"full_name":"Görevli A"}'),
  ('00000000-0000-0000-0000-0000000000a5', 'staffb@test.local',  '{"full_name":"Görevli B"}'),
  ('00000000-0000-0000-0000-0000000000a6', 'evil@test.local',
     '{"full_name":"  Evil  ","role":"admin","phone":"  ","department":" Turizm ","kvkk_consent_version":"2026-12"}');

-- Promote through the owner (bootstrap; in the app this is admin_set_user_role).
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000a1';
update public.profiles set role = 'staff' where id in ('00000000-0000-0000-0000-0000000000a4',
                                                       '00000000-0000-0000-0000-0000000000a5');
select tests.ok(
  (select role = 'student' and full_name = 'Evil' and phone is null and department = 'Turizm'
          and kvkk_consent_version = '2026-12' and kvkk_consent_at is not null
          and registration_status = 'pending' and not is_active
          and approval_code ~ '^KU-[A-F0-9]{24}$'
     from public.profiles where id = '00000000-0000-0000-0000-0000000000a6'),
  'public signup is always pending with a random approval code; role metadata is ignored');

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

insert into public.team_openings (id, title) values ('00000000-0000-0000-0000-00000000f001', 'Medya ekibi');

-- ===========================================================================
-- As admin: create events with admin_save_event
-- ===========================================================================
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);

select tests.ok(public.admin_save_event(null, jsonb_build_object(
  'slug', 'e1', 'title', 'Etkinlik 1', 'status', 'registration_open', 'capacity', 10,
  'starts_at', now() + interval '10 days', 'ends_at', now() + interval '11 days',
  'registration_deadline', now() + interval '5 days', 'registration_prefix', 'ABN', 'fee_amount', 150,
  'days', jsonb_build_array(
     jsonb_build_object('title', 'Gün 1', 'day_date', (current_date + 10)::text, 'sort_order', 0),
     jsonb_build_object('title', 'Gün 2', 'day_date', (current_date + 11)::text, 'sort_order', 1)),
  'activities', jsonb_build_array(
     jsonb_build_object('day_index', 0, 'title', 'Müze', 'starts_at_label', '10:00'),
     jsonb_build_object('day_index', 1, 'title', 'Atölye', 'starts_at_label', '14:00')),
  'check_cards', jsonb_build_array(
     jsonb_build_object('name', 'Otobüs', 'sort_order', 0),
     jsonb_build_object('name', 'Giriş', 'sort_order', 1))
)) is not null, 'admin_save_event creates an event with days, activities and check cards');

select tests.ok(public.admin_save_event(null, jsonb_build_object(
  'slug', 'e2', 'title', 'Kapasite 1', 'status', 'registration_open', 'capacity', 1,
  'starts_at', now() + interval '10 days', 'ends_at', now() + interval '10 days',
  'registration_deadline', now() + interval '5 days',
  'days', jsonb_build_array(jsonb_build_object('day_date', (current_date + 10)::text))
)) is not null, 'admin_save_event creates a capacity-1 event');

select public.admin_save_event(null, jsonb_build_object(
  'slug', 'e3', 'title', 'Süresi geçmiş', 'status', 'registration_open', 'capacity', 10,
  'starts_at', now() + interval '10 days', 'ends_at', now() + interval '10 days',
  'registration_deadline', now() - interval '1 day',
  'days', jsonb_build_array(jsonb_build_object('day_date', (current_date + 10)::text))));
select public.admin_save_event(null, jsonb_build_object(
  'slug', 'e4', 'title', 'Taslak', 'status', 'draft', 'capacity', 10,
  'starts_at', now() + interval '10 days', 'ends_at', now() + interval '10 days',
  'days', jsonb_build_array(jsonb_build_object('day_date', (current_date + 10)::text))));
select public.admin_save_event(null, jsonb_build_object(
  'slug', 'e5', 'title', 'İptal sınaması', 'status', 'registration_open', 'capacity', 10,
  'starts_at', now() + interval '10 days', 'ends_at', now() + interval '10 days',
  'registration_deadline', now() + interval '5 days',
  'days', jsonb_build_array(jsonb_build_object('day_date', (current_date + 10)::text))));

select tests.ok(
  (select count(*) = 1 and min(name) = 'Giriş' from public.event_check_cards
    where event_id = (select id from public.events where slug = 'e2')),
  'empty check_cards creates one card named Giriş');

select tests.throws($q$ select public.admin_save_event(null, '{"slug":"bad","title":"x","capacity":0,
  "starts_at":"2030-01-02","ends_at":"2030-01-01","days":[]}') $q$,
  'INVALID_INPUT', 'admin_save_event validates capacity, time range and days');

-- staff A is assigned to e1
reset role;
insert into public.event_staff_assignments (event_id, profile_id)
select id, '00000000-0000-0000-0000-0000000000a4' from public.events where slug = 'e1';

-- ===========================================================================
-- As student 1
-- ===========================================================================
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', true);

select tests.throws($q$ update public.profiles set role = 'admin'
  where id = '00000000-0000-0000-0000-0000000000a2' $q$, '42501', 'student cannot update own role');
select tests.throws($q$ update public.profiles set email = 'x@y.z'
  where id = '00000000-0000-0000-0000-0000000000a2' $q$, '42501', 'student cannot update own email');
select tests.throws($q$ update public.profiles set student_no = '9999'
  where id = '00000000-0000-0000-0000-0000000000a2' $q$, '42501', 'student cannot update own student_no');
select tests.throws($q$ update public.profiles set is_active = false
  where id = '00000000-0000-0000-0000-0000000000a2' $q$, '42501', 'student cannot update own is_active');
select tests.throws($q$ update public.profiles set kvkk_consent_version = 'x'
  where id = '00000000-0000-0000-0000-0000000000a2' $q$, '42501', 'student cannot update KVKK consent');
select tests.ok(tests.affected($q$ update public.profiles set phone = '05551112233'
  where id = '00000000-0000-0000-0000-0000000000a2' $q$) = 1, 'student can update own phone');
select tests.ok(tests.affected($q$ update public.profiles set full_name = 'Hacked'
  where id = '00000000-0000-0000-0000-0000000000a3' $q$) = 0, 'student cannot update another profile');
select tests.throws($q$ select public.admin_set_user_role('00000000-0000-0000-0000-0000000000a2', 'admin', true) $q$,
  'FORBIDDEN', 'student cannot call admin_set_user_role');

select tests.throws($q$ insert into public.event_registrations (event_id, profile_id, registration_no, checkin_token_hash)
  select id, '00000000-0000-0000-0000-0000000000a2', 'X-1', 'h' from public.events where slug = 'e1' $q$,
  '42501', 'student cannot insert registrations directly');
select tests.throws($q$ update public.event_registrations set status = 'confirmed' $q$,
  '42501', 'student cannot update registrations directly');
select tests.throws($q$ insert into public.registration_selections (registration_id, event_day_id)
  values (gen_random_uuid(), gen_random_uuid()) $q$,
  '42501', 'student cannot insert selections directly');
select tests.throws($q$ insert into public.audit_logs (action) values ('forged') $q$,
  '42501', 'student cannot insert audit rows');
select tests.throws($q$ select public.log_audit('report.export', 'event', null, '{}') $q$,
  'FORBIDDEN', 'student cannot call log_audit');
select tests.throws($q$ select public._audit('forged', null, null, '{}') $q$,
  '42501', 'student cannot call internal _audit');
select tests.throws($q$ insert into public.checkin_scans (registration_id, check_card_id)
  values (gen_random_uuid(), gen_random_uuid()) $q$, '42501', 'student cannot insert check-in scans');

select tests.throws($q$ select public.register_for_event(
  (select id from public.events where slug = 'e1'), '{}', '{}', '{}', 'hash-s1-e1', 'enc', 'EMS-AAAAA2') $q$,
  'DAY_REQUIRED', 'multi-day event needs a day');
select tests.throws($q$ select public.register_for_event(
  (select id from public.events where slug = 'e1'),
  array[(select d.id from public.event_days d join public.events e on e.id = d.event_id where e.slug = 'e2')],
  '{}', '{}', 'hash-s1-e1', 'enc', 'EMS-AAAAA2') $q$,
  'INVALID_DAY', 'day of another event is rejected');
select tests.throws($q$ select public.register_for_event(
  (select id from public.events where slug = 'e1'), '{}', '{}', '{}', 'hash-s1-e1', 'enc', 'bad') $q$,
  'INVALID_INPUT', 'malformed manual code is rejected');

select tests.ok((public.register_for_event(
  (select id from public.events where slug = 'e1'),
  array(select d.id from public.event_days d join public.events e on e.id = d.event_id where e.slug = 'e1'),
  array(select a.id from public.event_activities a join public.events e on e.id = a.event_id
         where e.slug = 'e1' and a.title = 'Müze'),
  '{"bus":true}', 'hash-s1-e1', 'enc', 'EMS-AAAAA2')).registration_no = 'ABN-000001',
  'register_for_event succeeds and numbers the registration ABN-000001');
select tests.throws($q$ select public.register_for_event(
  (select id from public.events where slug = 'e1'),
  array(select d.id from public.event_days d join public.events e on e.id = d.event_id where e.slug = 'e1'),
  '{}', '{}', 'hash-s1-e1b', 'enc', 'EMS-AAAAA3') $q$,
  'ALREADY_REGISTERED', 'second registration for the same event');
select tests.ok((select count(*) = 3 from public.registration_selections),
  'student sees own selections (2 days + 1 activity)');

select tests.throws($q$ select public.register_for_event(
  (select id from public.events where slug = 'e3'),
  array(select d.id from public.event_days d join public.events e on e.id = d.event_id where e.slug = 'e3'),
  '{}', '{}', 'hash-s1-e3', 'enc', 'EMS-AAAAA4') $q$,
  'REGISTRATION_CLOSED', 'registration after the deadline');

select tests.ok((public.register_for_event(
  (select id from public.events where slug = 'e5'),
  array(select d.id from public.event_days d join public.events e on e.id = d.event_id where e.slug = 'e5'),
  '{}', '{}', 'hash-s1-e5', 'enc', 'EMS-AAAAA5')).status = 'confirmed', 'student registers for e5');

insert into public.team_applications (opening_id, profile_id, note)
values ('00000000-0000-0000-0000-00000000f001', '00000000-0000-0000-0000-0000000000a2', 'Katılmak isterim');
select tests.ok(tests.affected($q$ update public.team_applications set status = 'accepted' $q$) = 0,
  'student cannot accept own team application');

-- ===========================================================================
-- As student 2
-- ===========================================================================
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a3', true);
select tests.ok((select count(*) = 0 from public.event_registrations),
  'student 2 cannot see student 1''s registrations');
select tests.ok((public.register_for_event(
  (select id from public.events where slug = 'e2'),
  array(select d.id from public.event_days d join public.events e on e.id = d.event_id where e.slug = 'e2'),
  '{}', '{}', 'hash-s2-e2', 'enc', 'EMS-BBBBB2')).registration_no = 'EMS-000002',
  'student 2 takes the only seat of e2 (EMS-000001 is taken by e5, which shares the prefix)');

-- student 1 now hits EVENT_FULL on e2
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', true);
select tests.throws($q$ select public.register_for_event(
  (select id from public.events where slug = 'e2'),
  array(select d.id from public.event_days d join public.events e on e.id = d.event_id where e.slug = 'e2'),
  '{}', '{}', 'hash-s1-e2', 'enc', 'EMS-AAAAA6') $q$,
  'EVENT_FULL', 'second student on a capacity-1 event');

select tests.ok(
  (select count(*) from public.event_seat_counts(array(select id from public.events where slug in ('e1','e2')))
    where registered_count = 1) = 2,
  'event_seat_counts returns one seat taken for e1 and e2');

-- ===========================================================================
-- Check-in
-- ===========================================================================
-- From migration 008 on (DB-02), a paid event needs a paid or waived payment
-- before check-in. Waive student 1's e1 fee as the owner; no-op on 001-007.
reset role;
do $$ begin
  if to_regclass('public.payments') is not null then
    execute $u$ update public.payments set status = 'waived'
      where registration_id = (select id from public.event_registrations
                                where checkin_token_hash = 'hash-s1-e1') $u$;
  end if;
end $$;
set local role authenticated;

-- staff B is not assigned to e1
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a5', true);
select tests.throws($q$ select public.record_checkin(
  (select id from public.events where slug = 'e1'), 'hash-s1-e1', null,
  (select d.id from public.event_days d join public.events e on e.id = d.event_id where e.slug = 'e1' and d.sort_order = 0)) $q$,
  'FORBIDDEN', 'unassigned staff cannot check in');

-- staff A is assigned to e1
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a4', true);
select tests.throws($q$ select public.record_checkin(
  (select id from public.events where slug = 'e1'), 'hash-s1-e1', null, null) $q$,
  'DAY_REQUIRED', 'multi-day check-in needs a day');
select tests.throws($q$ select public.record_checkin(
  (select id from public.events where slug = 'e1'), 'hash-s1-e1', 'EMS-AAAAA2',
  (select d.id from public.event_days d join public.events e on e.id = d.event_id where e.slug = 'e1' and d.sort_order = 0)) $q$,
  'INVALID_INPUT', 'token and manual code together are rejected');
select tests.throws($q$ select public.record_checkin(
  (select id from public.events where slug = 'e1'), 'nope', null,
  (select d.id from public.event_days d join public.events e on e.id = d.event_id where e.slug = 'e1' and d.sort_order = 0)) $q$,
  'NOT_FOUND', 'unknown token');
select tests.throws($q$ select public.record_checkin(
  (select id from public.events where slug = 'e1'), 'hash-s2-e2', null,
  (select d.id from public.event_days d join public.events e on e.id = d.event_id where e.slug = 'e1' and d.sort_order = 0)) $q$,
  'WRONG_EVENT', 'pass of another event');

select tests.ok((select r->>'check_card_name' = 'Otobüs' and r->>'next_check_card_name' = 'Giriş'
                    and not (r->>'duplicate')::boolean and not (r->>'completed')::boolean
                    and r->>'owner_name' = 'Öğrenci Bir' and r->>'registration_no' = 'ABN-000001'
  from public.record_checkin((select id from public.events where slug = 'e1'), 'hash-s1-e1', null,
    (select d.id from public.event_days d join public.events e on e.id = d.event_id
      where e.slug = 'e1' and d.sort_order = 0)) r),
  'first scan checks the first card (Otobüs), next is Giriş');
select tests.ok((select r->>'check_card_name' = 'Giriş' and r->>'next_check_card_name' is null
                    and not (r->>'duplicate')::boolean and (r->>'completed')::boolean
  from public.record_checkin((select id from public.events where slug = 'e1'), null, 'ems-aaaaa2',
    (select d.id from public.event_days d join public.events e on e.id = d.event_id
      where e.slug = 'e1' and d.sort_order = 0)) r),
  'second scan by manual code (case-insensitive) checks Giriş and completes');
select tests.ok((select (r->>'duplicate')::boolean and (r->>'completed')::boolean
  from public.record_checkin((select id from public.events where slug = 'e1'), 'hash-s1-e1', null,
    (select d.id from public.event_days d join public.events e on e.id = d.event_id
      where e.slug = 'e1' and d.sort_order = 0)) r),
  'third scan is reported as duplicate');
select tests.ok((select count(*) = 2 from public.checkin_scans), 'two scans stored (one per card)');
select tests.ok((select count(*) = 1 from public.event_attendance), 'one attendance row for the day');

-- ===========================================================================
-- As admin
-- ===========================================================================
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);

select tests.ok(tests.affected($q$ update public.team_applications set status = 'accepted'
  where opening_id = '00000000-0000-0000-0000-00000000f001' $q$) = 1,
  'admin team application update affects 1 row');

-- update e1: rename, keep everything else by id
select tests.ok(public.admin_save_event((select id from public.events where slug = 'e1'),
  jsonb_build_object(
    'title', 'Etkinlik 1 (güncel)',
    'days', (select jsonb_agg(jsonb_build_object('id', id, 'title', title, 'day_date', day_date, 'sort_order', sort_order)
                              order by sort_order)
               from public.event_days where event_id = (select id from public.events where slug = 'e1')),
    'activities', (select jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'day_index', d.sort_order,
                                                        'starts_at_label', a.starts_at_label))
                     from public.event_activities a join public.event_days d on d.id = a.event_day_id
                    where a.event_id = (select id from public.events where slug = 'e1')),
    'check_cards', (select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'sort_order', sort_order))
                      from public.event_check_cards where event_id = (select id from public.events where slug = 'e1'))
  )) = (select id from public.events where slug = 'e1'), 'admin_save_event updates an event by id');
select tests.ok((select title = 'Etkinlik 1 (güncel)' and capacity = 10 and fee_amount = 150
                   from public.events where slug = 'e1')
  and (select count(*) = 2 from public.event_days d join public.events e on e.id = d.event_id where e.slug = 'e1')
  and (select count(*) = 2 from public.event_activities a join public.events e on e.id = a.event_id where e.slug = 'e1')
  and (select count(*) = 2 from public.checkin_scans),
  'the update kept omitted fields, days, activities and scanned cards');

select tests.throws($q$ select public.admin_save_event((select id from public.events where slug = 'e1'),
  jsonb_build_object('days', jsonb_build_array(jsonb_build_object('day_date', (current_date + 20)::text)))) $q$,
  'IN_USE', 'admin_save_event refuses to delete a day that registrations use');

select tests.throws($q$ select public.admin_set_user_role('00000000-0000-0000-0000-0000000000a1', 'student', true) $q$,
  'FORBIDDEN', 'admin cannot demote themselves');
select tests.throws($q$ select public.admin_set_user_role('00000000-0000-0000-0000-0000000000a1', null, false) $q$,
  'FORBIDDEN', 'admin cannot deactivate themselves');
select tests.ok((public.admin_set_user_role('00000000-0000-0000-0000-0000000000a3', 'staff', true)).role = 'staff',
  'admin promotes student 2 to staff');
select (public.admin_set_user_role('00000000-0000-0000-0000-0000000000a3', 'student', true)).role \gset ignored_
select tests.ok((select count(*) = 2 from public.audit_logs where action = 'profile.role_change'),
  'role changes are audited');
select public.log_audit('report.export', 'event', (select id from public.events where slug = 'e1'), '{"kind":"csv"}');
select tests.ok((select count(*) = 1 from public.audit_logs
                  where action = 'report.export' and actor_id = '00000000-0000-0000-0000-0000000000a1'),
  'admin log_audit records report.export with the caller as actor');
select tests.ok((select count(*) = 3 from public.audit_logs where action = 'registration.create'
                   and actor_id in ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a3')),
  'student registrations wrote registration.create audit rows');
select tests.ok((select count(*) = 3 from public.audit_logs where action = 'checkin.scan'),
  'check-ins wrote checkin.scan audit rows');
select tests.ok((select count(*) = 6 from public.audit_logs where action = 'event.save'),
  'event saves wrote event.save audit rows');

-- ===========================================================================
-- Cancel and re-register
-- ===========================================================================
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', true);
select tests.ok((public.cancel_registration(
  (select id from public.event_registrations where registration_no = 'ABN-000001'))).status = 'cancelled',
  'student cancels own registration');
select tests.ok((public.cancel_registration(
  (select id from public.event_registrations where registration_no = 'ABN-000001'))).status = 'cancelled',
  'cancelling twice is a no-op');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a4', true);
select tests.throws($q$ select public.record_checkin(
  (select id from public.events where slug = 'e1'), 'hash-s1-e1', null,
  (select d.id from public.event_days d join public.events e on e.id = d.event_id where e.slug = 'e1' and d.sort_order = 0)) $q$,
  'REGISTRATION_CANCELLED', 'cancelled pass cannot check in');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', true);
select tests.ok((public.register_for_event(
  (select id from public.events where slug = 'e1'),
  array(select d.id from public.event_days d join public.events e on e.id = d.event_id where e.slug = 'e1'),
  '{}', '{}', 'hash-s1-e1-again', 'enc', 'EMS-AAAAA7')).registration_no = 'ABN-000002',
  'student who cancelled can register again');

reset role;
select id as reg_again from public.event_registrations where registration_no = 'ABN-000002' \gset
update public.events set registration_deadline = now() - interval '1 hour' where slug = 'e5';
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', true);
select tests.throws($q$ select public.cancel_registration(
  (select r.id from public.event_registrations r join public.events e on e.id = r.event_id where e.slug = 'e5')) $q$,
  'DEADLINE_PASSED', 'student cannot cancel after the deadline');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a3', true);
select tests.throws(format('select public.cancel_registration(%L)', :'reg_again'),
  'FORBIDDEN', 'student cannot cancel another student''s registration');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
select tests.ok((public.cancel_registration(
  (select r.id from public.event_registrations r join public.events e on e.id = r.event_id where e.slug = 'e5'))).status = 'cancelled',
  'admin can cancel after the deadline');
select tests.ok((select count(*) = 2 from public.audit_logs where action = 'registration.cancel'),
  'cancellations wrote registration.cancel audit rows (the repeated cancel did not)');

-- ===========================================================================
-- As anon
-- ===========================================================================
reset role;
set local role anon;
select set_config('request.jwt.claim.sub', '', true);

select tests.ok((select count(*) = 1 from public.events where slug = 'e1'), 'anon can read a registration_open event');
select tests.ok((select count(*) = 0 from public.events where slug = 'e4'), 'anon cannot read a draft event');
select tests.ok((select count(*) = 2 from public.event_days d join public.events e on e.id = d.event_id where e.slug = 'e1'),
  'anon can read days of a public event');
select tests.ok((select count(*) = 2 from public.event_check_cards c join public.events e on e.id = c.event_id where e.slug = 'e1'),
  'anon can read check cards of a public event');
select tests.ok((select count(*) = 0 from public.event_registrations), 'anon cannot read registrations');
select tests.ok((select count(*) = 0 from public.profiles), 'anon cannot read profiles');
select tests.ok((select count(*) = 1 from public.event_seat_counts(array(select id from public.events where slug = 'e1'))),
  'anon can call event_seat_counts');
select tests.throws($q$ select public.register_for_event(gen_random_uuid(), '{}', '{}', '{}', 'h', 'e', 'EMS-AAAAA2') $q$,
  '42501', 'anon cannot execute register_for_event');
select tests.throws($q$ select public.registration_fee_cleared(gen_random_uuid()) $q$,
  '42501', 'anon cannot execute registration_fee_cleared');

reset role;
select tests.ok(
  (select array_agg(p.proname::text order by p.proname)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute'))
  = array['current_role', 'event_seat_counts', 'is_admin', 'is_event_staff', 'is_staff'],
  'anon can execute only event_seat_counts and the role helpers');
select tests.ok(
  (select array_agg(p.proname::text order by p.proname)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and has_function_privilege('authenticated', p.oid, 'execute')
      -- functions added by 008-010 (DB-02) are checked in 008_010_payments_rls.sql
      and p.proname not in ('accept_cash_handoff', 'admin_delete_event', 'cancel_payment_claim',
        'complete_custody_transfer', 'create_cash_handoff', 'create_custody_transfer', 'event_custody_holdings',
        'event_participants_staff', 'mark_payment_refunded', 'receipt_upload_allowed', 'review_payment_claim',
        'submit_payment_claim', 'waive_payment'))
  = array['admin_save_event', 'admin_set_user_role', 'cancel_registration', 'current_role', 'event_seat_counts',
          'is_admin', 'is_event_staff', 'is_staff', 'log_audit', 'record_checkin', 'register_for_event'],
  'authenticated can execute only the listed RPCs and helpers');

\echo 'ALL TESTS PASSED'
rollback;
