-- Rollback for 015_waitlist.sql (WAIT-01). Deletes every waitlist entry.
-- Registrations created by promotion stay (they are normal registrations).

begin;

do $$
begin
  if to_regclass('public.automation_hooks') is not null then
    execute $sql$delete from public.automation_hooks where name = 'waitlist'$sql$;
  end if;
end;
$$;

drop trigger if exists events_waitlist_promote on public.events;
drop trigger if exists event_registrations_waitlist_promote on public.event_registrations;

drop function if exists public._waitlist_maintenance();
drop function if exists public.issue_checkin_token(uuid, text, text);
drop function if exists public.my_waitlist(uuid[]);
drop function if exists public.leave_waitlist(uuid);
drop function if exists public.join_waitlist(uuid, uuid[], uuid[], jsonb);
drop function if exists public._waitlist_after_event_update();
drop function if exists public._waitlist_after_registration_cancel();
drop function if exists public._promote_waitlist(uuid);
drop function if exists public._waitlist_position(uuid);
drop function if exists public._waitlist_expire(uuid, text);
drop function if exists public._waitlist_manual_code();
drop function if exists public._waitlist_payment_hours(public.events);
drop function if exists public._waitlist_open(public.events);
drop function if exists public._waitlist_now();

drop table if exists public.event_waitlist;

commit;
