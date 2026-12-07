-- Tests for migration 014 (otomasyon motoru: run_maintenance, kancalar, hız sınırlayıcı,
-- e-posta bütçesi, kota bekçisi, bildirim türleri tablosu).
--
-- Run against a LOCAL database with all migrations applied (scripts/db-test.sh does this).
-- Everything runs in one transaction and is rolled back. Time travel: app.clock.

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

create function tests.event(p_slug text) returns public.events
language sql stable security definer as $$ select * from public.events where slug = p_slug $$;

create function tests.reg(p_slug text, p_user text) returns public.event_registrations
language sql stable security definer as $$
  select r.* from public.event_registrations r join public.events e on e.id = r.event_id
   where e.slug = p_slug and r.profile_id = tests.uid(p_user)
   order by r.registered_at desc limit 1 $$;

create function tests.as_user(p_user text) returns void
language sql as $$ select set_config('request.jwt.claim.sub', tests.uid(p_user)::text, true) $$;

create function tests.clock(p_at timestamptz) returns void
language sql as $$ select set_config('app.clock', p_at::text, true) $$;

create function tests.days(p_slug text) returns uuid[]
language sql stable security definer as $$
  select array(select d.id from public.event_days d where d.event_id = (tests.event(p_slug)).id) $$;

-- Run the job like the cron route does (service role, no user)
create function tests.run() returns jsonb
language plpgsql as $$
declare v jsonb;
begin
  perform set_config('request.jwt.claim.sub', '', true);
  set local role service_role;
  v := public.run_maintenance();
  reset role;
  return v;
end $$;

-- Hook fixtures
create function tests.hook_ok() returns jsonb language sql as $$ select '{"touched": 1}'::jsonb $$;
create function tests.hook_bad() returns jsonb language plpgsql as $$
begin
  raise exception 'hook exploded';
end $$;

grant execute on all functions in schema tests to authenticated, anon, service_role;

-- ---------------------------------------------------------------------------
-- Fixtures: a1 admin, a2/a3/a5 students, a4 staff
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  (tests.uid('a1'), 'admin@test.local', '{"full_name":"Admin"}'),
  (tests.uid('a2'), 's1@test.local',    '{"full_name":"Öğrenci Bir"}'),
  (tests.uid('a3'), 's2@test.local',    '{"full_name":"Öğrenci İki"}'),
  (tests.uid('a4'), 'staff@test.local', '{"full_name":"Görevli A"}'),
  (tests.uid('a5'), 's3@test.local',    '{"full_name":"Öğrenci Üç"}');
update public.profiles set role = 'admin' where id = tests.uid('a1');
update public.profiles set role = 'staff' where id = tests.uid('a4');

set local role authenticated;
select tests.as_user('a1');
-- paid, deadline in 1 day, starts in 5 days
select public.admin_save_event(null, jsonb_build_object(
  'slug', 'dl', 'title', 'Ücretli Gezi', 'status', 'registration_open', 'capacity', 2,
  'starts_at', now() + interval '5 days', 'ends_at', now() + interval '5 days 4 hours',
  'registration_deadline', now() + interval '1 day', 'fee_amount', 100, 'payment_iban', 'TR00 0000 0000 0000 0000 0000 00',
  'days', jsonb_build_array(jsonb_build_object('day_date', (current_date + 5)::text))));
-- free, published, no deadline, starts in 2 days
select public.admin_save_event(null, jsonb_build_object(
  'slug', 'nd', 'title', 'Kahve', 'status', 'published', 'capacity', 10,
  'starts_at', now() + interval '2 days', 'ends_at', now() + interval '2 days 2 hours',
  'days', jsonb_build_array(jsonb_build_object('day_date', (current_date + 2)::text))));
-- override: automation must not touch it
select public.admin_save_event(null, jsonb_build_object(
  'slug', 'ov', 'title', 'Elle', 'status', 'registration_open', 'capacity', 10,
  'starts_at', now() + interval '2 days', 'ends_at', now() + interval '2 days 2 hours',
  'registration_deadline', now() + interval '1 day',
  'days', jsonb_build_array(jsonb_build_object('day_date', (current_date + 2)::text))));
-- auto_complete off
select public.admin_save_event(null, jsonb_build_object(
  'slug', 'ac', 'title', 'Kapanmaz', 'status', 'registration_open', 'capacity', 10,
  'starts_at', now() + interval '2 days', 'ends_at', now() + interval '2 days 2 hours',
  'days', jsonb_build_array(jsonb_build_object('day_date', (current_date + 2)::text))));
-- starts = ends: completes one day after start
select public.admin_save_event(null, jsonb_build_object(
  'slug', 'same', 'title', 'Anlık', 'status', 'registration_open', 'capacity', 10,
  'starts_at', now() + interval '2 days', 'ends_at', now() + interval '2 days',
  'days', jsonb_build_array(jsonb_build_object('day_date', (current_date + 2)::text))));
-- paid, never releases unpaid seats
select public.admin_save_event(null, jsonb_build_object(
  'slug', 'nr', 'title', 'Süresiz', 'status', 'registration_open', 'capacity', 10,
  'starts_at', now() + interval '5 days', 'ends_at', now() + interval '5 days 2 hours', 'fee_amount', 50,
  'days', jsonb_build_array(jsonb_build_object('day_date', (current_date + 5)::text))));
-- a draft in the past must stay a draft
select public.admin_save_event(null, jsonb_build_object(
  'slug', 'dr', 'title', 'Taslak', 'status', 'draft', 'capacity', 10,
  'starts_at', now() + interval '1 hour', 'ends_at', now() + interval '2 hours',
  'days', jsonb_build_array(jsonb_build_object('day_date', current_date::text))));
reset role;
update public.events set status_override = 'manual' where slug = 'ov';
update public.events set auto_complete = false where slug = 'ac';
update public.events set payment_deadline_hours = null where slug = 'nr';

select tests.ok((select payment_deadline_hours = 72 and auto_complete and status_override is null from tests.event('dl')),
  'new events default to a 72 h payment deadline, auto complete and no override');

-- Registrations
set local role authenticated;
select tests.as_user('a2');
select public.register_for_event((tests.event('dl')).id, tests.days('dl'), '{}', '{}', 'h-a2', 'enc-a2', 'EMS-AAAAA2');
select public.register_for_event((tests.event('nr')).id, tests.days('nr'), '{}', '{}', 'h-a2nr', 'enc-a2nr', 'EMS-AAAAB2');
select tests.as_user('a3');
select public.register_for_event((tests.event('dl')).id, tests.days('dl'), '{}', '{}', 'h-a3', 'enc-a3', 'EMS-AAAAA3');
select public.submit_payment_claim((tests.reg('dl','a3')).id, tests.uid('a3') || '/' || (tests.reg('dl','a3')).id || '/d1.pdf',
  'd1.pdf', 'application/pdf', '{}', false, false, false, 'weak', 'ocr');
reset role;
select tests.ok(
  (select count(*) = 2 from public.event_registrations r where r.event_id = (tests.event('dl')).id and r.status <> 'cancelled'),
  'paid event is full (capacity 2)');

-- An unexpired cash hand-off protects a5's seat; an expired one is cleaned up later
update public.events set capacity = 3 where slug = 'dl';
set local role authenticated;
select tests.as_user('a5');
select public.register_for_event((tests.event('dl')).id, tests.days('dl'), '{}', '{}', 'h-a5', 'enc-a5', 'EMS-AAAAA5');
reset role;
insert into public.cash_handoffs (payment_id, token_hash, amount, created_by, expires_at)
select p.id, 'cash-live', 100, tests.uid('a4'), now() + interval '30 days'
  from public.payments p where p.registration_id = (tests.reg('dl','a5')).id;
insert into public.cash_handoffs (payment_id, token_hash, amount, created_by, expires_at)
select p.id, 'cash-old', 100, tests.uid('a4'), now()
  from public.payments p where p.registration_id = (tests.reg('dl','a2')).id;
insert into public.custody_transfers (event_id, amount, channel, from_profile_id, token_hash)
values ((tests.event('dl')).id, 100, 'cash', tests.uid('a4'), 'custody-1');

-- ===========================================================================
-- Grants
-- ===========================================================================
set local role authenticated;
select tests.as_user('a1');
select tests.throws('select public.run_maintenance()', '42501', 'an admin session cannot run the job directly');
select tests.throws('select public.ops_usage()', '42501', 'ops_usage is not callable from the browser');
select tests.throws($q$ select public.rate_limit_hit('k', 60, 1) $q$, '42501', 'authenticated cannot call the rate limiter');
select tests.throws($q$ select public.log_automation_run('x', true, '{}') $q$, '42501', 'authenticated cannot write run logs');
select tests.ok((select count(*) = 0 from public.automation_runs), 'admin can read automation_runs (empty so far)');
select tests.throws($q$ insert into public.automation_hooks (name, fn) values ('evil', 'tests.hook_ok()'::regprocedure) $q$,
  '42501', 'an admin cannot register hooks from the browser');
select tests.throws($q$ update public.app_settings set value = '1000' $q$, '42501', 'an admin cannot change settings from the browser');
select tests.ok((select count(*) >= 2 from public.app_settings), 'an admin can read settings');
select tests.as_user('a2');
select tests.ok((select count(*) = 0 from public.app_settings), 'a student cannot read settings');
select tests.ok((select count(*) = 0 from public.automation_runs), 'a student cannot read automation_runs');
set local role anon;
select tests.throws('select public.run_maintenance()', '42501', 'anon cannot run the job');
select tests.throws($q$ select public.rate_limit_hit('k', 60, 1) $q$, '42501', 'anon cannot call the rate limiter');
reset role;
select tests.ok(
  has_function_privilege('service_role', 'public.run_maintenance()', 'execute')
  and has_function_privilege('service_role', 'public.ops_usage()', 'execute')
  and has_function_privilege('service_role', 'public.rate_limit_hit(text, integer, integer)', 'execute')
  and has_function_privilege('service_role', 'public.notification_send_budget()', 'execute')
  and not has_function_privilege('authenticated', 'public.notification_send_budget()', 'execute'),
  'service_role runs the job, usage, budget and rate limiter');
select tests.ok(
  (select bool_and(p.prosecdef and 'search_path=""' = any (p.proconfig))
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('run_maintenance', 'ops_usage', 'rate_limit_hit',
      'notification_send_budget', 'log_automation_run', '_storage_usage', '_setting_bigint')),
  'every automation function is security definer with an empty search_path');

-- ===========================================================================
-- Run 1: two hours later, nothing is due
-- ===========================================================================
select tests.clock(now() + interval '2 hours');
select tests.ok((select (s->>'ok')::boolean and (s->>'registration_closed')::int = 0 and (s->>'events_completed')::int = 0
                        and (s->>'unpaid_cancelled')::int = 0
                   from tests.run() s), 'early run: ok and nothing to do');
select tests.ok((tests.event('dr')).status = 'draft', 'a draft is never touched');
select tests.ok((select count(*) = 1 and bool_and(ok and finished_at is not null and job = 'maintenance')
                   from public.automation_runs), 'each run is logged in automation_runs');

-- ===========================================================================
-- Run 2: deadline passed (+1 day 1 hour)
-- ===========================================================================
select tests.clock(now() + interval '1 day 1 hour');
select tests.ok((select (s->>'registration_closed')::int = 1 and (s->>'cash_handoffs_deleted')::int = 1
                        and (s->>'custody_expired')::int = 1
                   from tests.run() s), 'deadline run closes one event and expires hand-offs');
select tests.ok((tests.event('dl')).status = 'registration_closed', 'registration closes when the deadline passed');
select tests.ok((tests.event('ov')).status = 'registration_open', 'status_override keeps the event untouched');
select tests.ok((tests.event('nd')).status = 'published', 'an event without deadline stays open until it starts');
select tests.ok(not exists (select 1 from public.cash_handoffs where token_hash = 'cash-old')
                and exists (select 1 from public.cash_handoffs where token_hash = 'cash-live'),
  'only expired unconsumed cash hand-offs are deleted');
select tests.ok((select status = 'cancelled' from public.custody_transfers where token_hash = 'custody-1'),
  'a pending custody transfer older than 24 h is cancelled');
select tests.ok(exists (select 1 from public.audit_logs where action = 'custody.expire' and actor_id is null
                         and metadata->>'actor' = 'system'), 'custody expiry is audited as system');
select tests.ok((tests.reg('dl','a2')).status <> 'cancelled', 'unpaid registration is kept before 72 h');

-- ===========================================================================
-- Run 3: +3 days 1 hour: payment timeout, start, end
-- ===========================================================================
select tests.clock(now() + interval '3 days 1 hour');
select tests.ok((select (s->>'unpaid_cancelled')::int = 1 from tests.run() s), 'one unpaid registration is cancelled');
select tests.ok((tests.reg('dl','a2')).status = 'cancelled' and (tests.reg('dl','a2')).cancelled_at is not null,
  'unpaid registration past 72 h is cancelled');
select tests.ok((tests.reg('dl','a3')).status <> 'cancelled', 'a registration with a receipt under review is kept');
select tests.ok((tests.reg('dl','a5')).status <> 'cancelled', 'a registration with an open cash hand-off is kept');
select tests.ok((tests.reg('nr','a2')).status <> 'cancelled', 'payment_deadline_hours = null never releases the seat');
select tests.ok((select count(*) = 1 from public.notification_outbox
                  where kind = 'registration_cancelled' and registration_id = (tests.reg('dl','a2')).id
                    and payload->>'reason' = 'payment_timeout' and payload->>'by_admin' = 'false'
                    and (payload->>'payment_deadline_hours')::int = 72),
  'the student is told the seat was released because of payment_timeout');
select tests.ok((select status = 'cancelled' from public.notification_outbox
                  where kind = 'payment_due' and registration_id = (tests.reg('dl','a2')).id),
  'the pending payment e-mails of the cancelled registration are withdrawn');
select tests.ok(exists (select 1 from public.audit_logs where action = 'registration.cancel' and actor_id is null
                         and target_id = (tests.reg('dl','a2')).id
                         and metadata->>'actor' = 'system' and metadata->>'reason' = 'payment_timeout'),
  'the automatic cancellation is audited with actor system');
select tests.ok((select status::text = 'pending' from public.payments where registration_id = (tests.reg('dl','a2')).id),
  'the payment row is kept (never deleted)');
select tests.ok((tests.event('nd')).status = 'completed', 'a started and finished event completes (no deadline)');
select tests.ok((tests.event('same')).status = 'completed', 'starts = ends completes one day after start');
select tests.ok((tests.event('ac')).status = 'registration_closed', 'auto_complete = false closes but does not complete');
select tests.ok((tests.event('ov')).status = 'registration_open', 'override still untouched');
select tests.ok((tests.event('dl')).status = 'registration_closed', 'the paid event has not ended yet');

-- Same minute again: nothing changes
create temp table snap as
  select (select jsonb_agg(to_jsonb(e) - 'updated_at' order by e.slug) from public.events e) as ev,
         (select jsonb_agg(to_jsonb(r) - 'updated_at' order by r.id) from public.event_registrations r) as regs,
         (select count(*) from public.notification_outbox) as outbox,
         (select count(*) from public.audit_logs) as audits;
select tests.ok((select (s->>'registration_closed')::int + (s->>'events_completed')::int + (s->>'unpaid_cancelled')::int
                        + (s->>'cash_handoffs_deleted')::int + (s->>'custody_expired')::int + (s->>'qr_tokens_cleared')::int = 0
                   from tests.run() s), 'second run in the same minute reports no changes');
select tests.ok((select s.ev = (select jsonb_agg(to_jsonb(e) - 'updated_at' order by e.slug) from public.events e)
                        and s.regs = (select jsonb_agg(to_jsonb(r) - 'updated_at' order by r.id) from public.event_registrations r)
                        and s.outbox = (select count(*) from public.notification_outbox)
                        and s.audits = (select count(*) from public.audit_logs)
                   from snap s), 'second run changes no events, registrations, e-mails or audit rows');

-- ===========================================================================
-- Run 4: 31 days after the paid event ended: completed + QR material cleared
-- ===========================================================================
select tests.clock(now() + interval '5 days 4 hours' + interval '31 days');
select tests.ok((select (s->>'events_completed')::int >= 1 and (s->>'qr_tokens_cleared')::int >= 2 from tests.run() s),
  'late run completes the paid event and clears QR material');
select tests.ok((tests.event('dl')).status = 'completed', 'paid event completed after it ended');
select tests.ok((tests.reg('dl','a3')).checkin_token_encrypted is null and (tests.reg('dl','a3')).checkin_token_hash = 'h-a3',
  'encrypted QR copy is deleted, the hash stays');
select tests.ok((tests.reg('ac','a3')).id is null, 'sanity: a3 never registered for ac');

-- ===========================================================================
-- Hooks: error isolation
-- ===========================================================================
insert into public.automation_hooks (name, fn, sort_order) values
  ('bad', 'tests.hook_bad()'::regprocedure, 1),
  ('good', 'tests.hook_ok()'::regprocedure, 2),
  ('off', 'tests.hook_bad()'::regprocedure, 3);
update public.automation_hooks set enabled = false where name = 'off';
select tests.ok((select not (s->>'ok')::boolean
                        and s #>> '{hooks,good,touched}' = '1'
                        and s #>> '{errors,hook:bad}' = 'hook exploded'
                        and not (s -> 'errors' ? 'hook:off')
                        and s ? 'runs_pruned'
                   from tests.run() s), 'a failing hook is reported while the next hook and later steps still run');
select tests.ok((select last_ok = false and last_error = 'hook exploded' from public.automation_hooks where name = 'bad')
                and (select last_ok and last_error is null from public.automation_hooks where name = 'good')
                and (select last_run_at is null from public.automation_hooks where name = 'off'),
  'hook status is recorded per hook; disabled hooks are skipped');
select tests.ok((select ok = false from public.automation_runs order by id desc limit 1), 'the run is marked not ok');
delete from public.automation_hooks;

-- ===========================================================================
-- Quota watch: one ops_alert per type per week
-- ===========================================================================
update public.app_settings set value = '1' where key = 'db_alert_bytes';
select tests.run();
select tests.ok((select count(*) = 1 from public.notification_outbox
                  where kind = 'ops_alert' and profile_id = tests.uid('a1') and payload->>'alert' = 'database_size'),
  'database over the threshold queues one ops_alert for each admin');
select tests.ok((select count(*) = 0 from public.notification_outbox where kind = 'ops_alert' and profile_id <> tests.uid('a1')),
  'only admins get ops alerts');
select tests.run();
select tests.ok((select count(*) = 1 from public.notification_outbox where kind = 'ops_alert'),
  'the same alert is not repeated in the same week');
select tests.clock(now() + interval '5 days 4 hours' + interval '38 days');
select tests.run();
select tests.ok((select count(*) = 2 from public.notification_outbox where kind = 'ops_alert'),
  'a week later the alert is sent again');
update public.app_settings set value = '419430400' where key = 'db_alert_bytes';

-- E-mail budget exhausted on 3 of the last 7 days
update public.app_settings set value = '22' where key = 'resend_daily_budget';   -- limit = 22 - 20 = 2
insert into public.notification_outbox (kind, profile_id, dedupe_key, status, sent_at)
select 'registration_confirmed', tests.uid('a2'), 'budget-test/' || d || '/' || i, 'sent',
       now() + interval '5 days 4 hours' + interval '38 days' - make_interval(days => d)
  from generate_series(1, 3) d, generate_series(1, 2) i;
select tests.run();
select tests.ok((select count(*) = 1 from public.notification_outbox where kind = 'ops_alert' and payload->>'alert' = 'email_budget'),
  'Resend budget exhausted on 3 of 7 days queues an email_budget alert');

-- ===========================================================================
-- E-mail budget (Europe/Istanbul day)
-- ===========================================================================
select tests.clock('2027-03-10 12:00:00+03');
insert into public.notification_outbox (kind, profile_id, dedupe_key, status, sent_at) values
  ('registration_confirmed', tests.uid('a3'), 'bt/1', 'sent', '2027-03-10 00:30:00+03'),
  ('registration_confirmed', tests.uid('a3'), 'bt/0', 'sent', '2027-03-09 23:30:00+03');
set local role service_role;
select tests.ok((select (b->>'limit')::int = 2 and (b->>'sent_today')::int = 1 and (b->>'remaining')::int = 1
                   from public.notification_send_budget() b), 'budget counts only today''s (Istanbul) e-mails');
reset role;
insert into public.notification_outbox (kind, profile_id, dedupe_key, status, sent_at) values
  ('registration_confirmed', tests.uid('a3'), 'bt/2', 'sent', '2027-03-10 09:00:00+03');
set local role service_role;
select tests.ok((select (b->>'remaining')::int = 0 from public.notification_send_budget() b), 'budget exhausted');
select tests.clock('2027-03-11 00:05:00+03');
select tests.ok((select (b->>'remaining')::int = 2 from public.notification_send_budget() b), 'budget resets at Istanbul midnight');
reset role;

-- ===========================================================================
-- ops_usage
-- ===========================================================================
set local role service_role;
select tests.ok((select (u->>'database_bytes')::bigint > 0 and u ? 'storage_by_bucket' and u ? 'emails_sent_today'
                        and u ? 'emails_sent_month' and u -> 'last_runs' ? 'maintenance' and u ? 'email_budget'
                   from public.ops_usage() u), 'ops_usage reports size, storage, e-mails and last runs');
select tests.as_user('a2');
select tests.throws('select public.ops_usage()', 'FORBIDDEN', 'ops_usage refuses a non-admin user context');
select set_config('request.jwt.claim.sub', '', true);
reset role;

-- ===========================================================================
-- Rate limiter
-- ===========================================================================
set local role service_role;
select tests.ok(not public.rate_limit_hit('signup:x', 60, 2), 'first hit is allowed');
select tests.ok(not public.rate_limit_hit('signup:x', 60, 2), 'second hit is allowed');
select tests.ok(public.rate_limit_hit('signup:x', 60, 2), 'third hit in the window is limited');
select tests.ok(not public.rate_limit_hit('signup:y', 60, 2), 'keys are independent');
select tests.clock('2027-03-11 00:07:00+03');
select tests.ok(not public.rate_limit_hit('signup:x', 60, 2), 'a new window starts fresh');
select tests.throws($q$ select public.rate_limit_hit('', 60, 2) $q$, 'INVALID_INPUT', 'empty key is rejected');
reset role;

-- Retention
insert into public.automation_runs (job, started_at, finished_at, ok) values ('maintenance', '2026-11-01', '2026-11-01', true);
select tests.ok((select (s->>'runs_pruned')::int >= 1 and (s->>'rate_limits_pruned')::int = 0 from tests.run() s),
  'runs older than 90 days are pruned');
select tests.clock('2027-03-12 12:00:00+03');
select tests.ok((select (s->>'rate_limits_pruned')::int = 3 from tests.run() s), 'rate limit rows older than a day are pruned');

-- ===========================================================================
-- notification_kinds and suppress mode
-- ===========================================================================
select tests.throws($q$ insert into public.notification_outbox (kind, profile_id, dedupe_key)
  values ('nope', '00000000-0000-0000-0000-0000000000a2', 'x-nope') $q$, '23503', 'unknown kinds are rejected by the foreign key');
insert into public.notification_kinds (kind, optional, priority) values ('future_kind', true, 6);
insert into public.notification_outbox (kind, profile_id, dedupe_key) values ('future_kind', tests.uid('a2'), 'x-future');
select tests.ok(true, 'later tasks add kinds by inserting a row');
select tests.ok((select count(*) = 15 from public.notification_kinds), 'all 13 kinds from 011 plus ops_alert are seeded');
select set_config('notifications.suppress', 'on', true);
select public._enqueue_notification('payment_due', tests.uid('a2'), 'suppressed/1', '{}'::jsonb);
select tests.ok(not exists (select 1 from public.notification_outbox where dedupe_key = 'suppressed/1'),
  'notifications.suppress = on skips enqueueing');
select set_config('notifications.suppress', '', true);
select public._enqueue_notification('payment_due', tests.uid('a2'), 'suppressed/2', '{}'::jsonb);
select tests.ok(exists (select 1 from public.notification_outbox where dedupe_key = 'suppressed/2'),
  'enqueueing works again when suppress is off');

\echo 'ALL TESTS PASSED'
rollback;
