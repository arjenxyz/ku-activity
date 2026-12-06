-- Tests for migration 011 (e-posta bildirimleri: outbox, tetikleyiciler, hatırlatmalar).
--
-- Run against the LOCAL database created by scripts/db-test.sh, with all
-- migrations applied. Everything runs in one transaction and is rolled back.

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

create function tests.reg(p_slug text, p_user text) returns uuid
language sql stable security definer as $$
  select r.id from public.event_registrations r join public.events e on e.id = r.event_id
   where e.slug = p_slug and r.profile_id = tests.uid(p_user)
   order by r.registered_at desc limit 1 $$;

create function tests.pay(p_slug text, p_user text) returns public.payments
language sql stable security definer as $$
  select p.* from public.payments p where p.registration_id = tests.reg(p_slug, p_user) $$;

create function tests.as_user(p_user text) returns void
language sql as $$ select set_config('request.jwt.claim.sub', tests.uid(p_user)::text, true) $$;

-- Outbox rows (owner rights, ignores RLS)
create function tests.n(p_kind text, p_user text, p_status text default null) returns integer
language sql stable security definer as $$
  select count(*)::integer from public.notification_outbox
   where kind = p_kind and profile_id = tests.uid(p_user) and (p_status is null or status = p_status) $$;

create function tests.row(p_kind text, p_user text) returns public.notification_outbox
language sql stable security definer as $$
  select * from public.notification_outbox
   where kind = p_kind and profile_id = tests.uid(p_user) order by created_at desc, id limit 1 $$;

-- Make every pending row due now (test shortcut for send_after)
create function tests.make_due() returns void
language sql security definer as $$
  update public.notification_outbox set send_after = now() - interval '1 second' where status = 'pending' $$;

-- Mark everything currently claimable as sent (like a successful cron run)
create function tests.drain() returns integer
language plpgsql security definer as $$
declare r record; n integer := 0;
begin
  for r in select * from public.claim_notifications(200) loop
    perform public.finish_notification(r.id, 're_' || n, null, true);
    n := n + 1;
  end loop;
  return n;
end $$;

grant execute on all functions in schema tests to authenticated, anon, service_role;

-- ---------------------------------------------------------------------------
-- Fixtures: a1 admin, a2/a3/a6 students, a4 staff assigned to p1
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  (tests.uid('a1'), 'admin@test.local', '{"full_name":"Admin"}'),
  (tests.uid('a2'), 's1@test.local',    '{"full_name":"Öğrenci Bir"}'),
  (tests.uid('a3'), 's2@test.local',    '{"full_name":"Öğrenci İki"}'),
  (tests.uid('a4'), 'staff@test.local', '{"full_name":"Görevli A"}'),
  (tests.uid('a6'), 's3@test.local',    '{"full_name":"Öğrenci Üç"}');
update public.profiles set role = 'admin' where id = tests.uid('a1');
update public.profiles set role = 'staff' where id = tests.uid('a4');
update public.profiles
   set registration_status = 'approved', is_active = true, approval_code = null
 where id in (tests.uid('a1'), tests.uid('a2'), tests.uid('a3'), tests.uid('a4'), tests.uid('a6'));

set local role authenticated;
select tests.as_user('a1');
select public.admin_save_event(null, jsonb_build_object(
  'slug', 'p1', 'title', 'Kapadokya Gezisi', 'status', 'registration_open', 'capacity', 10,
  'location', 'Otogar', 'starts_at', now() + interval '10 days', 'ends_at', now() + interval '10 days 8 hours',
  'registration_deadline', now() + interval '5 days', 'fee_amount', 150, 'payment_iban', 'TR00 0000 0000 0000 0000 0000 00',
  'days', jsonb_build_array(jsonb_build_object('day_date', (current_date + 10)::text))));
select public.admin_save_event(null, jsonb_build_object(
  'slug', 'f1', 'title', 'Kahve Buluşması', 'status', 'registration_open', 'capacity', 10,
  'starts_at', now() + interval '10 days', 'ends_at', now() + interval '10 days',
  'days', jsonb_build_array(jsonb_build_object('day_date', (current_date + 10)::text))));
insert into public.event_staff_assignments (event_id, profile_id) values (tests.event('p1'), tests.uid('a4'));

-- ===========================================================================
-- Registration e-mails
-- ===========================================================================
select tests.as_user('a2');
select public.register_for_event(tests.event('f1'), array(select id from public.event_days where event_id = tests.event('f1')),
  '{}', '{}', 'h-a2-f1', 'enc', 'EMS-AAAAA2');
select public.register_for_event(tests.event('p1'), array(select id from public.event_days where event_id = tests.event('p1')),
  '{}', '{}', 'h-a2-p1', 'enc', 'EMS-AAAAA3');

reset role;
select tests.ok(tests.n('registration_confirmed', 'a2') = 1, 'free event registration queues registration_confirmed');
select tests.ok(tests.n('payment_due', 'a2') = 1, 'paid event registration queues payment_due');
select tests.ok(tests.n('registration_confirmed', 'a2') = 1 and tests.n('payment_due', 'a2') = 1,
  'a paid registration does not also queue registration_confirmed');
select tests.ok((select (r).payload #>> '{payment,payment_code}' = (tests.pay('p1','a2')).payment_code
                    and ((r).payload #>> '{payment,amount_due}')::numeric = 150
                    and (r).payload #>> '{payment,iban}' like 'TR00%'
                    and (r).payload #>> '{event,title}' = 'Kapadokya Gezisi'
                    and (r).dedupe_key = 'payment-due/' || tests.reg('p1','a2')
                   from tests.row('payment_due', 'a2') r),
  'payment_due carries code, amount, IBAN, event snapshot and a stable dedupe key');

select public._enqueue_notification('payment_due', tests.uid('a2'), 'payment-due/' || tests.reg('p1','a2'), '{}'::jsonb);
select tests.ok(tests.n('payment_due', 'a2') = 1, 'the same dedupe key never creates a second row');

-- Permissions
set local role authenticated;
select tests.as_user('a2');
select tests.ok((select count(*) = 0 from public.notification_outbox), 'a student cannot read the outbox');
select tests.throws('select * from public.claim_notifications(10)', '42501', 'a student cannot claim notifications');
select tests.throws($q$ select public.finish_notification(gen_random_uuid(), 'x', null, true) $q$, '42501',
  'a student cannot finish notifications');
select tests.throws($q$ select public.enqueue_due_notifications() $q$, '42501', 'a student cannot enqueue reminders');
select tests.throws($q$ select public._enqueue_notification('payment_due', auth.uid(), 'x-forged', '{}'::jsonb) $q$, '42501',
  'a student cannot write to the outbox through the internal helper');
select tests.throws($q$ insert into public.notification_outbox (kind, profile_id, dedupe_key)
  values ('payment_due', auth.uid(), 'x-forged') $q$, '42501', 'a student cannot insert outbox rows');
select tests.as_user('a1');
select tests.ok((select count(*) >= 2 from public.notification_outbox), 'an admin can read the outbox');
select tests.throws($q$ update public.notification_outbox set status = 'sent' $q$, '42501', 'an admin cannot edit the outbox');

-- Preferences
select tests.as_user('a6');
insert into public.notification_preferences (profile_id, reminders_enabled) values (tests.uid('a6'), false);
select tests.ok((select count(*) = 1 from public.notification_preferences), 'a student creates and reads own preferences');
select tests.throws($q$ update public.notification_preferences set suppressed_at = null $q$, '42501',
  'a student cannot clear their own suppression');
select tests.throws($q$ insert into public.notification_preferences (profile_id) values ('00000000-0000-0000-0000-0000000000a2') $q$,
  '42501', 'a student cannot create preferences for someone else');
select tests.throws($q$ update public.notification_preferences set email_locale = 'de' $q$,
  '23514', 'only tr and en are accepted as e-mail language');
select tests.as_user('a2');
select tests.ok((select count(*) = 0 from public.notification_preferences), 'a student cannot read others'' preferences');

-- ===========================================================================
-- Claim and finish
-- ===========================================================================
set local role service_role;
select tests.ok((select count(*) = 2 and bool_and(to_email = 's1@test.local' and full_name = 'Öğrenci Bir' and locale = 'tr')
                   from public.claim_notifications(50)),
  'claim returns due rows with the recipient address, name and default language (tr)');
select tests.ok((select count(*) = 0 from public.claim_notifications(50)), 'claimed rows are not returned twice');
select tests.ok(tests.n('payment_due', 'a2', 'sending') = 1, 'claimed rows are in sending state');

select public.finish_notification((tests.row('payment_due','a2')).id, null, 'rate limited', true);
select tests.ok((select status = 'pending' and attempts = 1 and send_after > now() + interval '4 minutes'
                   and last_error = 'rate limited' from tests.row('payment_due','a2')),
  'a retryable error re-queues the row with a back-off');
select public.finish_notification((tests.row('registration_confirmed','a2')).id, 're_123', null, true);
select tests.ok((select status = 'sent' and resend_id = 're_123' and sent_at is not null
                   from tests.row('registration_confirmed','a2')),
  'a successful send is recorded with the Resend id');
reset role;
update public.notification_outbox set attempts = 5 where id = (tests.row('payment_due','a2')).id;
set local role service_role;
select public.finish_notification((tests.row('payment_due','a2')).id, null, 'boom', true);
select tests.ok((tests.row('payment_due','a2')).status = 'failed', 'after five attempts a row fails for good');

-- ===========================================================================
-- Payments: rejected receipt, approval, cash, waiver
-- ===========================================================================
set local role authenticated;
select tests.as_user('a2');
select public.submit_payment_claim(tests.reg('p1','a2'), tests.uid('a2') || '/' || tests.reg('p1','a2') || '/d1.pdf',
  'd1.pdf', 'application/pdf', '{}', false, false, false, 'weak', 'ocr');
reset role;
select tests.ok((select count(*) = 0 from public.notification_outbox where kind like 'payment_%' and status = 'pending'),
  'uploading a receipt sends no e-mail (the student just saw it on screen)');
set local role authenticated;
select tests.as_user('a1');
select public.review_payment_claim((select id from public.payment_claims where payment_id = (tests.pay('p1','a2')).id),
  false, 'Açıklamada ödeme kodu yok', false);
reset role;
select tests.ok((select (r).payload #>> '{payment,reason}' = 'Açıklamada ödeme kodu yok'
                   and (r).dedupe_key like 'payment-rejected/%' from tests.row('payment_rejected','a2') r),
  'a rejected receipt queues payment_rejected with the reason');

set local role authenticated;
select tests.as_user('a2');
select public.submit_payment_claim(tests.reg('p1','a2'), tests.uid('a2') || '/' || tests.reg('p1','a2') || '/d2.pdf',
  'd2.pdf', 'application/pdf', '{}', true, true, true, 'strong', 'pdf-text');
select tests.as_user('a1');
select public.review_payment_claim((select id from public.payment_claims
   where payment_id = (tests.pay('p1','a2')).id and status = 'awaiting_review'), true, '', true);
reset role;
select tests.ok(tests.n('payment_confirmed', 'a2') = 1
                and (tests.row('payment_confirmed','a2')).payload #>> '{payment,method}' = 'transfer',
  'approving a receipt queues payment_confirmed (transfer)');
select tests.ok(tests.n('payment_rejected', 'a2') = 1, 'the earlier rejection is not repeated');

-- Cash hand-off
set local role authenticated;
select tests.as_user('a3');
select public.register_for_event(tests.event('p1'), array(select id from public.event_days where event_id = tests.event('p1')),
  '{}', '{}', 'h-a3-p1', 'enc', 'EMS-BBBBB2');
select public.create_cash_handoff(tests.reg('p1','a3'), 'tok-a3');
select tests.as_user('a4');
select public.accept_cash_handoff('tok-a3');
reset role;
select tests.ok((select (r).payload #>> '{payment,method}' = 'cash'
                   and (r).payload #>> '{payment,received_by}' = 'Görevli A'
                 from tests.row('payment_confirmed','a3') r),
  'accepting cash queues payment_confirmed (cash) naming who received it');
select tests.ok(tests.n('payment_due', 'a3', 'cancelled') = 1,
  'the unsent payment_due is cancelled once the payment is complete');

-- Waiver
set local role authenticated;
select tests.as_user('a6');
select public.register_for_event(tests.event('p1'), array(select id from public.event_days where event_id = tests.event('p1')),
  '{}', '{}', 'h-a6-p1', 'enc', 'EMS-CCCCC2');
select tests.as_user('a1');
select public.waive_payment((tests.pay('p1','a6')).id, 'Gönüllü ekip');
reset role;
select tests.ok(tests.n('payment_waived', 'a6') = 1, 'a waiver queues payment_waived');

-- ===========================================================================
-- Cancellations
-- ===========================================================================
set local role authenticated;
select tests.as_user('a2');
select public.cancel_registration(tests.reg('f1','a2'));
reset role;
select tests.ok(tests.n('registration_cancelled', 'a2') = 0,
  'a student cancelling their own free registration gets no e-mail');

set local role authenticated;
select tests.as_user('a1');
select public.cancel_registration(tests.reg('p1','a3'));
reset role;
select tests.ok((select ((r).payload ->> 'refund_pending')::boolean and ((r).payload ->> 'by_admin')::boolean
                 from tests.row('registration_cancelled','a3') r),
  'an admin cancelling a paid registration queues registration_cancelled with refund pending');
select tests.ok((select count(*) = 0 from public.notification_outbox
                  where registration_id = tests.reg('p1','a3') and status = 'pending'
                    and kind not in ('registration_cancelled')),
  'other pending e-mails for that registration are cancelled');
set local role authenticated;
select tests.as_user('a1');
select public.mark_payment_refunded((tests.pay('p1','a3')).id, 'IBAN''a iade edildi');
reset role;
select tests.ok((tests.row('refund_completed','a3')).payload #>> '{payment,note}' = 'IBAN''a iade edildi',
  'marking a refund queues refund_completed');

-- ===========================================================================
-- Event changes are coalesced; a reverted change sends nothing
-- ===========================================================================
set local role service_role;
select tests.drain();
reset role;
update public.events set location = 'Kampüs önü' where id = tests.event('p1');
update public.events set starts_at = starts_at + interval '1 hour', ends_at = ends_at + interval '1 hour'
 where id = tests.event('p1');
select tests.ok(tests.n('event_changed', 'a2') = 1 and tests.n('event_changed', 'a6') = 1
                and tests.n('event_changed', 'a3') = 0,
  'two quick edits make one event_changed per active registrant (none for the cancelled one)');
select tests.ok((select (r).payload #>> '{old,location}' = 'Otogar' and (r).payload #>> '{new,location}' = 'Kampüs önü'
                   and (r).send_after > now() + interval '14 minutes'
                 from tests.row('event_changed','a2') r),
  'event_changed keeps the original values and waits 15 minutes for more edits');
update public.events set location = 'Otogar', starts_at = starts_at - interval '1 hour', ends_at = ends_at - interval '1 hour'
 where id = tests.event('p1');
select tests.make_due();
set local role service_role;
select tests.drain();
reset role;
select tests.ok((tests.row('event_changed','a2')).status = 'skipped'
                and (tests.row('event_changed','a2')).skip_reason = 'no_net_change',
  'an edit that is reverted before sending is skipped');

-- ===========================================================================
-- Reminders
-- ===========================================================================
set local role authenticated;
select tests.as_user('a1');
select public.admin_save_event(null, jsonb_build_object(
  'slug', 'r1', 'title', 'Yarınki Atölye', 'status', 'registration_open', 'capacity', 10,
  'starts_at', now() + interval '20 hours', 'ends_at', now() + interval '22 hours',
  'days', jsonb_build_array(jsonb_build_object('day_date', (current_date + 1)::text))));
select public.admin_save_event(null, jsonb_build_object(
  'slug', 'r2', 'title', 'Akşam Yürüyüşü', 'status', 'registration_open', 'capacity', 10,
  'starts_at', now() + interval '90 minutes', 'ends_at', now() + interval '3 hours',
  'days', jsonb_build_array(jsonb_build_object('day_date', current_date::text))));
select tests.as_user('a2');
select public.register_for_event(tests.event('r1'), array(select id from public.event_days where event_id = tests.event('r1')),
  '{}', '{}', 'h-a2-r1', 'enc', 'EMS-DDDDD2');
select public.register_for_event(tests.event('r2'), array(select id from public.event_days where event_id = tests.event('r2')),
  '{}', '{}', 'h-a2-r2', 'enc', 'EMS-DDDDD3');
select tests.as_user('a6');
select public.register_for_event(tests.event('r1'), array(select id from public.event_days where event_id = tests.event('r1')),
  '{}', '{}', 'h-a6-r1', 'enc', 'EMS-EEEEE2');
select tests.as_user('a3');
select public.register_for_event(tests.event('r1'), array(select id from public.event_days where event_id = tests.event('r1')),
  '{}', '{}', 'h-a3-r1', 'enc', 'EMS-EEEEE3');
reset role;
-- a2 and a6 registered two days ago; a3 just now
update public.event_registrations set registered_at = now() - interval '2 days'
 where id in (tests.reg('r1','a2'), tests.reg('r1','a6'), tests.reg('r2','a2'));

set local role service_role;
select tests.ok((select (r->>'reminder_24h')::int = 2 and (r->>'reminder_2h')::int = 1
                 from public.enqueue_due_notifications() r),
  'enqueue makes 24h reminders for early registrants and a 2h reminder for the near event');
select tests.ok((select (r->>'reminder_24h')::int = 0 and (r->>'reminder_2h')::int = 0
                 from public.enqueue_due_notifications() r),
  'running enqueue again adds nothing');
reset role;
select tests.ok(tests.n('event_reminder_24h', 'a3') = 0,
  'someone who registered within the last 24 hours gets no 24h reminder');

-- a6 has reminders turned off; r1 is then moved by an hour before the cron sends
update public.events set starts_at = starts_at + interval '1 hour', ends_at = ends_at + interval '1 hour'
 where id = tests.event('r1');
set local role service_role;
select tests.drain();
reset role;
select tests.ok((tests.row('event_reminder_24h','a6')).skip_reason = 'opted_out', 'opted-out reminders are skipped');
select tests.ok((tests.row('event_reminder_24h','a2')).skip_reason = 'event_moved',
  'a reminder for the old start time is skipped after the event moves');
select tests.ok((tests.row('event_reminder_2h','a2')).status = 'sent', 'the 2h reminder is sent');
set local role service_role;
select public.enqueue_due_notifications();
reset role;
select tests.ok(tests.n('event_reminder_24h', 'a2', 'pending') = 1, 'a fresh 24h reminder is queued for the new time');

-- Payment reminder: once, only after 48 hours, only while unpaid
set local role authenticated;
select tests.as_user('a1');
select public.admin_save_event(null, jsonb_build_object(
  'slug', 'p2', 'title', 'Kamp', 'status', 'registration_open', 'capacity', 10, 'fee_amount', 400,
  'starts_at', now() + interval '7 days', 'ends_at', now() + interval '9 days',
  'days', jsonb_build_array(jsonb_build_object('day_date', (current_date + 7)::text))));
select tests.as_user('a2');
select public.register_for_event(tests.event('p2'), array(select id from public.event_days where event_id = tests.event('p2')),
  '{}', '{}', 'h-a2-p2', 'enc', 'EMS-FFFFF2');
reset role;
set local role service_role;
select public.enqueue_due_notifications();
reset role;
select tests.ok(tests.n('payment_reminder', 'a2') = 0, 'no payment reminder in the first 48 hours');
update public.event_registrations set registered_at = now() - interval '3 days' where id = tests.reg('p2','a2');
set local role service_role;
select public.enqueue_due_notifications();
select public.enqueue_due_notifications();
reset role;
select tests.ok(tests.n('payment_reminder', 'a2') = 1, 'one payment reminder after 48 hours, never two');

-- ===========================================================================
-- Event cancelled (archived or deleted before it starts)
-- ===========================================================================
update public.events set status = 'archived' where id = tests.event('p2');
select tests.ok(tests.n('event_cancelled', 'a2') = 1
                and (tests.row('event_cancelled','a2')).priority = 1,
  'archiving a future event queues event_cancelled with top priority');
select tests.ok(tests.n('payment_reminder', 'a2', 'cancelled') = 1, 'its pending payment reminder is cancelled');

set local role authenticated;
select tests.as_user('a1');
select public.admin_save_event(null, jsonb_build_object(
  'slug', 'd1', 'title', 'Silinecek', 'status', 'registration_open', 'capacity', 10,
  'starts_at', now() + interval '5 days', 'ends_at', now() + interval '5 days',
  'days', jsonb_build_array(jsonb_build_object('day_date', (current_date + 5)::text))));
select tests.as_user('a6');
select public.register_for_event(tests.event('d1'), array(select id from public.event_days where event_id = tests.event('d1')),
  '{}', '{}', 'h-a6-d1', 'enc', 'EMS-GGGGG2');
select tests.as_user('a1');
select public.admin_delete_event(tests.event('d1'));
reset role;
select tests.ok((select (r).payload #>> '{event,title}' = 'Silinecek' from tests.row('event_cancelled','a6') r),
  'deleting a future event still e-mails its registrants');

-- ===========================================================================
-- Suppression (bounce / complaint)
-- ===========================================================================
set local role service_role;
select tests.ok(public.suppress_email_address(' S1@TEST.local ', 'bounce') = 1, 'suppression matches the address case-insensitively');
reset role;
select tests.ok((select count(*) = 0 from public.notification_outbox where profile_id = tests.uid('a2') and status = 'pending'),
  'pending e-mails to a suppressed address are skipped');
select public._enqueue_notification('waitlist_seat_open', tests.uid('a2'), 'waitlist/test', '{}'::jsonb);
set local role service_role;
select tests.drain();
reset role;
select tests.ok((tests.row('waitlist_seat_open','a2')).skip_reason = 'suppressed', 'a suppressed address gets nothing, even transactional');

-- Daily cap on optional e-mails
reset role;
update public.notification_preferences set suppressed_at = null where profile_id = tests.uid('a2');
insert into public.notification_outbox (kind, profile_id, dedupe_key, status, sent_at)
select 'event_reminder_2h', tests.uid('a2'), 'cap/' || g, 'sent', now() from generate_series(1, 4) g;
update public.notification_preferences set quiet_hours_enabled = false where profile_id = tests.uid('a2');
insert into public.notification_outbox (kind, profile_id, event_id, dedupe_key, payload)
values ('event_changed', tests.uid('a2'), tests.event('p1'), 'cap/over', '{"old":{"location":"x"}}');
set local role service_role;
select tests.drain();
reset role;
select tests.ok((select skip_reason = 'daily_cap' from public.notification_outbox where dedupe_key = 'cap/over'),
  'more than four optional e-mails a day are capped');

-- ===========================================================================
-- Quiet hours (22:00-08:00 Europe/Istanbul)
-- ===========================================================================
update public.notification_preferences set quiet_hours_enabled = true where profile_id = tests.uid('a2');
delete from public.notification_outbox where dedupe_key like 'cap/%';
insert into public.notification_outbox (kind, profile_id, event_id, dedupe_key, payload) values
  ('event_changed', tests.uid('a2'), tests.event('p1'), 'quiet/changed', '{"old":{"location":"x"}}'),
  ('waitlist_seat_open', tests.uid('a2'), null, 'quiet/waitlist', '{}');
select set_config('notifications.clock', '2027-01-10 23:30:00+03', true);
set local role service_role;
select tests.drain();
reset role;
select tests.ok((select status = 'pending' and send_after = '2027-01-11 08:00:00+03'
                   from public.notification_outbox where dedupe_key = 'quiet/changed'),
  'at 23:30 a non-urgent e-mail is held until 08:00 Istanbul time');
select tests.ok((select status = 'sent' from public.notification_outbox where dedupe_key = 'quiet/waitlist'),
  'urgent e-mails are not held by quiet hours');
select set_config('notifications.clock', '2027-01-11 07:59:00+03', true);
update public.notification_outbox set send_after = now() - interval '1 second' where dedupe_key = 'quiet/changed';
set local role service_role;
select tests.drain();
reset role;
select tests.ok((select send_after = '2027-01-11 08:00:00+03' from public.notification_outbox where dedupe_key = 'quiet/changed'),
  'at 07:59 it is held until 08:00 the same morning');
select set_config('notifications.clock', '2027-01-11 08:00:00+03', true);
update public.notification_outbox set send_after = now() - interval '1 second' where dedupe_key = 'quiet/changed';
set local role service_role;
select tests.drain();
reset role;
select tests.ok((select status = 'sent' from public.notification_outbox where dedupe_key = 'quiet/changed'),
  'at 08:00 it is sent');
update public.notification_preferences set quiet_hours_enabled = false where profile_id = tests.uid('a2');
insert into public.notification_outbox (kind, profile_id, event_id, dedupe_key, payload)
values ('event_changed', tests.uid('a2'), tests.event('p1'), 'quiet/off', '{"old":{"location":"x"}}');
select set_config('notifications.clock', '2027-01-10 23:30:00+03', true);
set local role service_role;
select tests.drain();
reset role;
select tests.ok((select status = 'sent' from public.notification_outbox where dedupe_key = 'quiet/off'),
  'quiet hours can be turned off per person');
select set_config('notifications.clock', '', true);

-- ===========================================================================
-- E-mail language
-- ===========================================================================
update public.notification_preferences set email_locale = 'en' where profile_id = tests.uid('a6');
insert into public.notification_outbox (kind, profile_id, dedupe_key, payload)
values ('waitlist_seat_open', tests.uid('a6'), 'lang/en', '{}');
set local role service_role;
select tests.ok((select locale = 'en' from public.claim_notifications(50) where dedupe_key = 'lang/en'),
  'claim returns the recipient''s e-mail language');
reset role;

-- ===========================================================================
-- Hygiene
-- ===========================================================================
select tests.ok(
  (select bool_and(p.prosecdef and 'search_path=public' = any (p.proconfig))
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('_enqueue_notification', '_cancel_pending_notifications',
      '_notify_registration_insert', '_notify_registration_update', '_notify_payment_update',
      '_notify_event_update', '_notify_event_delete', 'enqueue_due_notifications', 'claim_notifications',
      'finish_notification', 'suppress_email_address')),
  'every notification function is security definer with search_path = public');
select tests.ok(
  not has_function_privilege('anon', 'public.claim_notifications(integer)', 'execute')
  and not has_function_privilege('authenticated', 'public.suppress_email_address(text, text)', 'execute')
  and has_function_privilege('service_role', 'public.claim_notifications(integer)', 'execute'),
  'only service_role can run the worker functions');

\echo 'ALL TESTS PASSED'
rollback;
