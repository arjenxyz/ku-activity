-- Rollback for 008_payments.sql (DB-02).
-- EMERGENCY USE ONLY, before real data exists: it deletes every payment,
-- receipt claim, cash hand-off and custody transfer. After go-live, restore
-- from a backup instead (OPS-01). Run 010_down.sql and 009_down.sql first.

begin;

drop trigger if exists event_staff_assignments_audit on public.event_staff_assignments;
drop trigger if exists events_fee_lock on public.events;
drop trigger if exists event_registrations_create_payment on public.event_registrations;

drop function if exists public.admin_delete_event(uuid);
drop function if exists public.event_custody_holdings(uuid);
drop function if exists public.waive_payment(uuid, text);
drop function if exists public.complete_custody_transfer(text);
drop function if exists public.create_custody_transfer(uuid, numeric, text, text, text);
drop function if exists public.accept_cash_handoff(text);
drop function if exists public.create_cash_handoff(uuid, text);
drop function if exists public.review_payment_claim(uuid, boolean, text, boolean);
drop function if exists public.cancel_payment_claim(uuid);
drop function if exists public.submit_payment_claim(uuid, text, text, text, jsonb, boolean, boolean, boolean, text, text);
drop function if exists public.mark_payment_refunded(uuid, text);
drop function if exists public.event_participants_staff(uuid);
drop function if exists public._staff_assignment_audit();
drop function if exists public._events_fee_lock();
drop function if exists public._registration_create_payment();
drop function if exists public._payment_code(text);

drop view if exists public.event_participants;

drop table if exists public.custody_transfers;
drop table if exists public.cash_handoffs;
drop table if exists public.payment_claims;
drop table if exists public.payments;
drop type if exists public.payment_status;

-- Restore DB-01's placeholder fee rule and cancel_registration (from 007).
create or replace function public.registration_fee_cleared(p_registration_id uuid) returns boolean
language sql stable security definer set search_path = public as $$ select true $$;

create or replace function public.cancel_registration(p_registration_id uuid)
returns public.event_registrations
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_reg public.event_registrations%rowtype;
  v_deadline timestamptz;
  v_admin boolean := public.is_admin();
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;

  select * into v_reg from public.event_registrations where id = p_registration_id for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_reg.profile_id <> v_uid and not v_admin then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  -- Re-checked after the lock: a second click returns the cancelled row unchanged.
  if v_reg.status = 'cancelled' then
    return v_reg;
  end if;

  if not v_admin then
    select registration_deadline into v_deadline from public.events where id = v_reg.event_id;
    if v_deadline is not null and now() > v_deadline then
      raise exception 'DEADLINE_PASSED' using errcode = 'P0001';
    end if;
  end if;

  update public.event_registrations
     set status = 'cancelled', cancelled_at = now()
   where id = p_registration_id
  returning * into v_reg;

  perform public._audit('registration.cancel', 'registration', v_reg.id,
    jsonb_build_object('event_id', v_reg.event_id, 'by_admin', v_reg.profile_id <> v_uid));

  return v_reg;
end;
$$;


revoke execute on function public.registration_fee_cleared(uuid) from public, anon, authenticated;
revoke execute on function public.cancel_registration(uuid) from public, anon;
grant execute on function public.cancel_registration(uuid) to authenticated;

commit;
