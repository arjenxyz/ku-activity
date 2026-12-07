-- 015: waitlist with automatic seat release (WAIT-01)
--
-- When an event is full a student joins the waitlist. When a seat frees up
-- (a registration is cancelled, an unpaid seat is released, capacity is
-- raised) the first person in line is registered automatically, in the same
-- transaction that freed the seat, and gets one e-mail. No admin action.
--
-- Design notes
-- * Promotion runs under the same row lock on public.events that
--   register_for_event takes, so capacity is never exceeded and two freed
--   seats always go to two different people.
-- * The promoted registration is created like a normal one (registration_no
--   sequence, payment row via the 008 trigger). The QR token cannot be made
--   here (it is encrypted with the app's CHECKIN_TOKEN_SECRET), so the row
--   gets an unusable placeholder hash and checkin_token_encrypted = null; the
--   app issues the real token the first time the student opens the pass
--   (issue_checkin_token below). The manual code is generated here.
-- * E-mail: the 011 insert trigger would queue registration_confirmed or
--   payment_due; for a promoted registration those are cancelled and a single
--   'waitlist_seat_open' mail (payload promoted = true, with payment details)
--   is queued instead. 'waitlist_seat_open' already exists in 011, so no new
--   notification kind is needed. Joining the list sends no mail.
-- * Paid events: a promoted person must pay within
--   least(events.payment_deadline_hours, 24) hours (24 when AUTO-01's column
--   does not exist; no release when the column is null). _waitlist_maintenance
--   releases the seat after that and the next person is promoted.
-- * When registration closes or the event starts, waiting rows become
--   'expired' (no e-mail).
--
-- Error codes: SEATS_AVAILABLE (join while seats are free), plus 007's
-- UNAUTHORIZED, FORBIDDEN, NOT_FOUND, REGISTRATION_CLOSED, ALREADY_REGISTERED,
-- DAY_REQUIRED, INVALID_DAY, INVALID_ACTIVITY, INVALID_INPUT.
--
-- Rollback: supabase/rollback/015_down.sql

-- ---------------------------------------------------------------------------
-- Schema
-- ---------------------------------------------------------------------------
create table public.event_waitlist (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'waiting'
    check (status in ('waiting', 'promoted', 'left', 'expired')),
  -- What the student chose when joining; reused for the promoted registration.
  day_ids uuid[] not null default '{}',
  activity_ids uuid[] not null default '{}',
  logistics jsonb not null default '{}'::jsonb check (jsonb_typeof(logistics) = 'object'),
  created_at timestamptz not null default now(),
  promoted_at timestamptz,
  promoted_registration_id uuid references public.event_registrations(id) on delete set null,
  closed_at timestamptz,
  -- Why a row ended: left | registration_closed | event_started | ineligible
  -- | already_registered | days_changed | payment_timeout
  end_reason text
);

create unique index event_waitlist_one_waiting
  on public.event_waitlist (event_id, profile_id) where status = 'waiting';
create index event_waitlist_queue_idx
  on public.event_waitlist (event_id, created_at, id) where status = 'waiting';
create index event_waitlist_profile_idx on public.event_waitlist (profile_id);
create index event_waitlist_promoted_idx
  on public.event_waitlist (promoted_registration_id) where promoted_registration_id is not null;

alter table public.event_waitlist enable row level security;

-- Students see only their own rows, admins all, staff none.
create policy event_waitlist_select on public.event_waitlist
  for select to authenticated
  using (profile_id = (select auth.uid()) or (select public.is_admin()));

revoke all on public.event_waitlist from anon, authenticated;
grant select on public.event_waitlist to authenticated;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- "Now" with AUTO-01's test clock (app.clock), so time-travel tests work.
create or replace function public._waitlist_now()
returns timestamptz
language sql
stable
set search_path = public
as $$
  select coalesce(nullif(current_setting('app.clock', true), '')::timestamptz, now())
$$;

-- Same rule as register_for_event plus "not started yet".
create or replace function public._waitlist_open(p_event public.events)
returns boolean
language sql
stable
set search_path = public
as $$
  select p_event.status in ('registration_open', 'published')
     and (p_event.registration_deadline is null or public._waitlist_now() <= p_event.registration_deadline)
     and p_event.starts_at > public._waitlist_now()
$$;

-- Payment window for a promoted person, in hours; null = never released.
create or replace function public._waitlist_payment_hours(p_event public.events)
returns integer
language plpgsql
stable
set search_path = public
as $$
declare
  v_json jsonb := to_jsonb(p_event);
begin
  if not (v_json ? 'payment_deadline_hours') then
    return 24;                                    -- AUTO-01 not installed: default 72 -> 24
  end if;
  if v_json->'payment_deadline_hours' = 'null'::jsonb then
    return null;                                  -- admin turned automatic release off
  end if;
  return least((v_json->>'payment_deadline_hours')::integer, 24);
end;
$$;

-- EMS-XXXXXX from a strong random source (gen_random_uuid), same alphabet as
-- src/lib/checkin-token.ts generateManualCode.
create or replace function public._waitlist_manual_code()
returns text
language plpgsql
volatile
set search_path = public
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea;
  v_code text;
  v_try integer := 0;
begin
  loop
    v_try := v_try + 1;
    v_bytes := uuid_send(gen_random_uuid());
    v_code := 'EMS-';
    for i in 0..5 loop
      v_code := v_code || substr(v_alphabet, 1 + (get_byte(v_bytes, i) % 32), 1);
    end loop;
    exit when not exists (select 1 from public.event_registrations where manual_code = v_code);
    if v_try >= 50 then
      raise exception 'INVALID_INPUT' using errcode = 'P0001', detail = 'manual code space exhausted';
    end if;
  end loop;
  return v_code;
end;
$$;

-- Ends every waiting row of an event (no e-mail).
create or replace function public._waitlist_expire(p_event_id uuid, p_reason text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  update public.event_waitlist
     set status = 'expired', closed_at = public._waitlist_now(), end_reason = p_reason
   where event_id = p_event_id and status = 'waiting';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Promotion
-- ---------------------------------------------------------------------------
create or replace function public._promote_waitlist(p_event_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.events%rowtype;
  v_row public.event_waitlist%rowtype;
  v_reg public.event_registrations%rowtype;
  v_pay public.payments%rowtype;
  v_has_pay boolean;
  v_active integer;
  v_seq integer;
  v_day_ids uuid[];
  v_act_ids uuid[];
  v_hours integer;
  v_promoted integer := 0;
begin
  -- Same lock as register_for_event: serialises every seat change of the event.
  select * into v_event from public.events where id = p_event_id for update;
  if not found then
    return 0;
  end if;
  if not public._waitlist_open(v_event) then
    perform public._waitlist_expire(p_event_id,
      case when v_event.starts_at <= public._waitlist_now() then 'event_started' else 'registration_closed' end);
    return 0;
  end if;

  loop
    select count(*) into v_active
      from public.event_registrations
     where event_id = p_event_id and status <> 'cancelled';
    exit when v_event.capacity is not null and v_active >= v_event.capacity;

    select * into v_row
      from public.event_waitlist
     where event_id = p_event_id and status = 'waiting'
     order by created_at, id
     limit 1
     for update;
    exit when not found;

    -- Same eligibility as register_for_event.
    if not exists (select 1 from public.profiles where id = v_row.profile_id and role = 'student' and is_active) then
      update public.event_waitlist
         set status = 'expired', closed_at = public._waitlist_now(), end_reason = 'ineligible'
       where id = v_row.id;
      continue;
    end if;
    if exists (select 1 from public.event_registrations
                where event_id = p_event_id and profile_id = v_row.profile_id and status <> 'cancelled') then
      update public.event_waitlist
         set status = 'expired', closed_at = public._waitlist_now(), end_reason = 'already_registered'
       where id = v_row.id;
      continue;
    end if;

    -- Days/activities may have been edited since joining: keep what still exists.
    select coalesce(array_agg(id), '{}') into v_day_ids
      from public.event_days where event_id = p_event_id and id = any (v_row.day_ids);
    select coalesce(array_agg(id), '{}') into v_act_ids
      from public.event_activities where event_id = p_event_id and id = any (v_row.activity_ids);
    if exists (select 1 from public.event_days where event_id = p_event_id) and cardinality(v_day_ids) = 0 then
      update public.event_waitlist
         set status = 'expired', closed_at = public._waitlist_now(), end_reason = 'days_changed'
       where id = v_row.id;
      continue;
    end if;

    -- registration_no exactly as register_for_event numbers it.
    v_seq := v_event.registration_seq;
    loop
      v_seq := v_seq + 1;
      exit when not exists (
        select 1 from public.event_registrations
        where registration_no = v_event.registration_prefix || '-' || lpad(v_seq::text, 6, '0'));
    end loop;
    update public.events set registration_seq = v_seq where id = p_event_id;
    v_event.registration_seq := v_seq;

    insert into public.event_registrations (
      event_id, profile_id, registration_no, logistics, checkin_token_hash,
      checkin_token_encrypted, manual_code, status
    ) values (
      p_event_id, v_row.profile_id,
      v_event.registration_prefix || '-' || lpad(v_seq::text, 6, '0'),
      v_row.logistics,
      -- Placeholder: nobody knows a token for it; the app replaces it (issue_checkin_token).
      'waitlist-pending:' || gen_random_uuid()::text || gen_random_uuid()::text,
      null,
      public._waitlist_manual_code(),
      'confirmed'
    )
    returning * into v_reg;

    insert into public.registration_selections (registration_id, event_day_id)
    select v_reg.id, d from unnest(v_day_ids) d;
    insert into public.registration_selections (registration_id, event_activity_id)
    select v_reg.id, a from unnest(v_act_ids) a;

    update public.event_waitlist
       set status = 'promoted', promoted_at = public._waitlist_now(),
           promoted_registration_id = v_reg.id, closed_at = public._waitlist_now()
     where id = v_row.id;

    -- One e-mail instead of registration_confirmed / payment_due.
    perform public._cancel_pending_notifications(
      v_reg.id, array['registration_confirmed', 'payment_due'], 'waitlist_promoted');

    select * into v_pay from public.payments where registration_id = v_reg.id;
    v_has_pay := found and v_pay.amount_due > 0;
    v_hours := public._waitlist_payment_hours(v_event);

    perform public._enqueue_notification(
      'waitlist_seat_open', v_row.profile_id, 'waitlist-promoted/' || v_row.id,
      jsonb_build_object(
        'event', public._notification_event_json(v_event),
        'registration_no', v_reg.registration_no,
        'promoted', true,
        'hold_until', case when v_has_pay and v_hours is not null
                           then public._waitlist_now() + make_interval(hours => v_hours) end,
        'payment', case when v_has_pay then jsonb_build_object(
          'amount_due', v_pay.amount_due,
          'payment_code', v_pay.payment_code,
          'iban', v_event.payment_iban) end
      ),
      p_event_id, v_reg.id, case when v_has_pay then v_pay.id end, now(), 2::smallint
    );

    perform public._audit('waitlist.promote', 'registration', v_reg.id,
      jsonb_build_object('event_id', p_event_id, 'waitlist_id', v_row.id,
                         'registration_no', v_reg.registration_no));

    v_promoted := v_promoted + 1;
  end loop;

  return v_promoted;
end;
$$;

-- ---------------------------------------------------------------------------
-- Triggers: a seat freed up or the event changed
-- A failed promotion never blocks the cancellation or the admin's save: the
-- error is swallowed (subtransaction rolled back) and the 15-minute
-- maintenance hook retries.
-- ---------------------------------------------------------------------------
create or replace function public._waitlist_after_registration_cancel()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled'
     and exists (select 1 from public.event_waitlist where event_id = new.event_id and status = 'waiting') then
    begin
      perform public._promote_waitlist(new.event_id);
    exception when others then
      raise warning 'waitlist promotion failed for event %: %', new.event_id, sqlerrm;
    end;
  end if;
  return new;
end;
$$;

create trigger event_registrations_waitlist_promote
  after update of status on public.event_registrations
  for each row execute function public._waitlist_after_registration_cancel();

create or replace function public._waitlist_after_event_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (new.capacity is distinct from old.capacity
      or new.status is distinct from old.status
      or new.registration_deadline is distinct from old.registration_deadline
      or new.starts_at is distinct from old.starts_at)
     and exists (select 1 from public.event_waitlist where event_id = new.id and status = 'waiting') then
    begin
      perform public._promote_waitlist(new.id);
    exception when others then
      raise warning 'waitlist promotion failed for event %: %', new.id, sqlerrm;
    end;
  end if;
  return new;
end;
$$;

create trigger events_waitlist_promote
  after update of capacity, status, registration_deadline, starts_at on public.events
  for each row execute function public._waitlist_after_event_update();

-- ---------------------------------------------------------------------------
-- RPC: join_waitlist / leave_waitlist / waitlist_status
-- ---------------------------------------------------------------------------
create or replace function public._waitlist_position(p_row_id uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::integer
    from public.event_waitlist w
    join public.event_waitlist me on me.id = p_row_id
   where w.event_id = me.event_id and w.status = 'waiting'
     and (w.created_at, w.id) <= (me.created_at, me.id)
$$;

create or replace function public.join_waitlist(
  p_event_id uuid,
  p_day_ids uuid[] default '{}',
  p_activity_ids uuid[] default '{}',
  p_logistics jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_event public.events%rowtype;
  v_row public.event_waitlist%rowtype;
  v_day_ids uuid[] := coalesce((select array_agg(distinct x) from unnest(p_day_ids) x where x is not null), '{}');
  v_act_ids uuid[] := coalesce((select array_agg(distinct x) from unnest(p_activity_ids) x where x is not null), '{}');
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.profiles where id = v_uid and role = 'student' and is_active) then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;
  if p_logistics is not null and jsonb_typeof(p_logistics) <> 'object' then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;

  select * into v_event from public.events where id = p_event_id for update;
  if not found or v_event.status not in ('published', 'registration_open', 'registration_closed', 'completed') then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if not public._waitlist_open(v_event) then
    raise exception 'REGISTRATION_CLOSED' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.event_registrations
              where event_id = p_event_id and profile_id = v_uid and status <> 'cancelled') then
    raise exception 'ALREADY_REGISTERED' using errcode = 'P0001';
  end if;

  -- Idempotent: a second click returns the same place in line.
  select * into v_row from public.event_waitlist
   where event_id = p_event_id and profile_id = v_uid and status = 'waiting';
  if found then
    return jsonb_build_object('status', 'waiting', 'position', public._waitlist_position(v_row.id));
  end if;

  if v_event.capacity is null or (
    select count(*) from public.event_registrations
     where event_id = p_event_id and status <> 'cancelled') < v_event.capacity then
    raise exception 'SEATS_AVAILABLE' using errcode = 'P0001';
  end if;

  if exists (select 1 from public.event_days where event_id = p_event_id) and cardinality(v_day_ids) = 0 then
    raise exception 'DAY_REQUIRED' using errcode = 'P0001';
  end if;
  if (select count(*) from public.event_days where event_id = p_event_id and id = any (v_day_ids))
     <> cardinality(v_day_ids) then
    raise exception 'INVALID_DAY' using errcode = 'P0001';
  end if;
  if (select count(*) from public.event_activities where event_id = p_event_id and id = any (v_act_ids))
     <> cardinality(v_act_ids) then
    raise exception 'INVALID_ACTIVITY' using errcode = 'P0001';
  end if;

  insert into public.event_waitlist (event_id, profile_id, day_ids, activity_ids, logistics, created_at)
  values (p_event_id, v_uid, v_day_ids, v_act_ids, coalesce(p_logistics, '{}'::jsonb), clock_timestamp())
  returning * into v_row;

  perform public._audit('waitlist.join', 'event', p_event_id, jsonb_build_object('waitlist_id', v_row.id));

  return jsonb_build_object('status', 'waiting', 'position', public._waitlist_position(v_row.id));
end;
$$;

create or replace function public.leave_waitlist(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;
  update public.event_waitlist
     set status = 'left', closed_at = public._waitlist_now(), end_reason = 'left'
   where event_id = p_event_id and profile_id = v_uid and status = 'waiting'
  returning id into v_id;
  if v_id is not null then
    perform public._audit('waitlist.leave', 'event', p_event_id, jsonb_build_object('waitlist_id', v_id));
  end if;
  return jsonb_build_object('status', case when v_id is null then 'none' else 'left' end);
end;
$$;

-- The caller's own entries with their place in line. Never returns other
-- people's names or positions, only how many are waiting in total.
create or replace function public.my_waitlist(p_event_ids uuid[] default null)
returns table (
  waitlist_id uuid,
  event_id uuid,
  status text,
  queue_position integer,
  waiting_total integer,
  created_at timestamptz,
  promoted_registration_id uuid,
  end_reason text
)
language sql
stable
security definer
set search_path = public
as $$
  select w.id, w.event_id, w.status,
         case when w.status = 'waiting' then public._waitlist_position(w.id) end,
         (select count(*)::integer from public.event_waitlist t
           where t.event_id = w.event_id and t.status = 'waiting'),
         w.created_at, w.promoted_registration_id, w.end_reason
    from public.event_waitlist w
   where w.profile_id = auth.uid()
     and (p_event_ids is null or w.event_id = any (p_event_ids))
   order by w.created_at desc
   limit 200
$$;

-- ---------------------------------------------------------------------------
-- QR token for a promoted registration (placeholder hash, no encrypted blob).
-- Owner only, only while no token was issued; the app passes a fresh token.
-- ---------------------------------------------------------------------------
create or replace function public.issue_checkin_token(
  p_registration_id uuid,
  p_token_hash text,
  p_token_encrypted text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_reg public.event_registrations%rowtype;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;
  if nullif(btrim(p_token_hash), '') is null or nullif(btrim(p_token_encrypted), '') is null
     or p_token_hash like 'waitlist-pending:%' then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;
  select * into v_reg from public.event_registrations where id = p_registration_id for update;
  if not found or (v_reg.profile_id <> v_uid and not public.is_admin()) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_reg.checkin_token_encrypted is not null then
    return false;                                -- already issued (e.g. a second tab)
  end if;
  -- Only promoted registrations wait for a token. AUTO-01 (014) clears tokens of
  -- events that ended long ago: those must not get a new one.
  if v_reg.checkin_token_hash not like 'waitlist-pending:%' then
    raise exception 'REGISTRATION_CLOSED' using errcode = 'P0001';
  end if;
  update public.event_registrations
     set checkin_token_hash = p_token_hash, checkin_token_encrypted = p_token_encrypted
   where id = p_registration_id;
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Maintenance hook (AUTO-01 runs it every 15 minutes)
-- 1. expire waiting rows of events that closed or started;
-- 2. release promoted seats that were not paid in time (the cancel trigger
--    then promotes the next person);
-- 3. safety net: promote wherever seats are free and people wait.
-- Idempotent: a second run changes nothing.
-- ---------------------------------------------------------------------------
create or replace function public._waitlist_maintenance()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := public._waitlist_now();
  v_event public.events%rowtype;
  v_item record;
  v_expired integer := 0;
  v_released integer := 0;
  v_promoted integer := 0;
  v_hours integer;
begin
  for v_event in
    select e.* from public.events e
     where exists (select 1 from public.event_waitlist w where w.event_id = e.id and w.status = 'waiting')
       and not public._waitlist_open(e)
  loop
    v_expired := v_expired + public._waitlist_expire(v_event.id,
      case when v_event.starts_at <= v_now then 'event_started' else 'registration_closed' end);
  end loop;

  for v_item in
    select w.id as waitlist_id, w.promoted_at, r.id as registration_id, e as event
      from public.event_waitlist w
      join public.event_registrations r on r.id = w.promoted_registration_id
      join public.events e on e.id = r.event_id
      join public.payments p on p.registration_id = r.id
     where w.status = 'promoted'
       and r.status = 'confirmed'
       and p.status = 'pending' and p.amount_paid = 0 and p.amount_due > 0
       and not exists (select 1 from public.payment_claims c
                        where c.payment_id = p.id and c.status = 'awaiting_review')
       and not exists (select 1 from public.cash_handoffs h
                        where h.payment_id = p.id and (h.consumed_at is not null or h.expires_at > v_now))
  loop
    v_hours := public._waitlist_payment_hours(v_item.event);
    continue when v_hours is null or v_item.promoted_at + make_interval(hours => v_hours) > v_now;
    update public.event_waitlist
       set status = 'expired', end_reason = 'payment_timeout', closed_at = v_now
     where id = v_item.waitlist_id;
    update public.event_registrations
       set status = 'cancelled', cancelled_at = now()
     where id = v_item.registration_id and status = 'confirmed';
    perform public._audit('registration.cancel', 'registration', v_item.registration_id,
      jsonb_build_object('event_id', (v_item.event).id, 'reason', 'payment_timeout', 'by', 'system',
                         'source', 'waitlist'));
    v_released := v_released + 1;
  end loop;

  for v_event in
    select e.* from public.events e
     where exists (select 1 from public.event_waitlist w where w.event_id = e.id and w.status = 'waiting')
       and public._waitlist_open(e)
       and (e.capacity is null or (select count(*) from public.event_registrations r
                                    where r.event_id = e.id and r.status <> 'cancelled') < e.capacity)
  loop
    v_promoted := v_promoted + public._promote_waitlist(v_event.id);
  end loop;

  return jsonb_build_object('expired', v_expired, 'released', v_released, 'promoted', v_promoted);
end;
$$;

-- Register with AUTO-01's hook table when it exists (migration 014).
do $$
begin
  if to_regclass('public.automation_hooks') is not null then
    execute $sql$
      insert into public.automation_hooks (name, fn, enabled)
      values ('waitlist', 'public._waitlist_maintenance()'::regprocedure, true)
      on conflict (name) do update set fn = excluded.fn, enabled = true
    $sql$;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke execute on function public._waitlist_now() from public, anon, authenticated;
revoke execute on function public._waitlist_open(public.events) from public, anon, authenticated;
revoke execute on function public._waitlist_payment_hours(public.events) from public, anon, authenticated;
revoke execute on function public._waitlist_manual_code() from public, anon, authenticated;
revoke execute on function public._waitlist_expire(uuid, text) from public, anon, authenticated;
revoke execute on function public._promote_waitlist(uuid) from public, anon, authenticated;
revoke execute on function public._waitlist_after_registration_cancel() from public, anon, authenticated;
revoke execute on function public._waitlist_after_event_update() from public, anon, authenticated;
revoke execute on function public._waitlist_position(uuid) from public, anon, authenticated;
revoke execute on function public._waitlist_maintenance() from public, anon, authenticated;
revoke execute on function public.join_waitlist(uuid, uuid[], uuid[], jsonb) from public, anon;
revoke execute on function public.leave_waitlist(uuid) from public, anon;
revoke execute on function public.my_waitlist(uuid[]) from public, anon;
revoke execute on function public.issue_checkin_token(uuid, text, text) from public, anon;

grant execute on function public.join_waitlist(uuid, uuid[], uuid[], jsonb) to authenticated;
grant execute on function public.leave_waitlist(uuid) to authenticated;
grant execute on function public.my_waitlist(uuid[]) to authenticated;
grant execute on function public.issue_checkin_token(uuid, text, text) to authenticated;
grant execute on function public._waitlist_maintenance() to service_role;
