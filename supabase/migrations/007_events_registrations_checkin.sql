-- 007: events, registrations and QR check-in schema + RPCs (DB-01)
--
-- Moves the app's event model (slug, prefix, fee, IBAN, planning, ordered
-- check cards), registrations (manual code, check-card progress) and
-- check-in scans into Postgres. Every multi-step write runs atomically in a
-- security definer RPC that locks its target rows first and re-checks state
-- after the lock.
--
-- Error convention: raise exception '<CODE>' using errcode = 'P0001'. Codes:
-- UNAUTHORIZED, FORBIDDEN, NOT_FOUND, REGISTRATION_CLOSED, EVENT_FULL,
-- ALREADY_REGISTERED, DAY_REQUIRED, INVALID_DAY, INVALID_ACTIVITY,
-- DEADLINE_PASSED, WRONG_EVENT, REGISTRATION_CANCELLED, FEE_NOT_CLEARED,
-- IN_USE, INVALID_INPUT.
--
-- Rollback: supabase/rollback/007_down.sql

-- ---------------------------------------------------------------------------
-- Schema
-- ---------------------------------------------------------------------------
alter table public.events
  add column slug text unique,                 -- not null enforced after backfill (table is empty in prod)
  add column registration_prefix text not null default 'EMS',
  add column registration_seq integer not null default 0,
  add column fee_amount numeric(10,2) not null default 0 check (fee_amount >= 0),
  add column payment_iban text,
  add column planning jsonb not null default '{}'::jsonb;
alter table public.events alter column slug set not null;

alter table public.event_activities add column starts_at_label text;   -- app stores free text like "10:00"

create table public.event_check_cards (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  name text not null,
  sort_order integer not null,
  -- deferrable so admin_save_event can reorder cards inside one transaction
  unique (event_id, sort_order) deferrable initially deferred
);

alter table public.event_registrations
  add column manual_code text unique,          -- format EMS-XXXXXX (see src/lib/checkin-token.ts)
  add column check_card_index integer not null default 0,
  add column cancelled_at timestamptz;

create table public.checkin_scans (
  id uuid primary key default gen_random_uuid(),
  registration_id uuid not null references public.event_registrations(id) on delete cascade,
  check_card_id uuid not null references public.event_check_cards(id) on delete cascade,
  event_day_id uuid references public.event_days(id) on delete set null,
  scanned_by uuid references public.profiles(id) on delete set null,
  scanned_at timestamptz not null default now(),
  unique (registration_id, check_card_id)
);

-- Re-registration after cancelling: one active registration per student and event.
alter table public.event_registrations
  drop constraint if exists event_registrations_event_id_profile_id_key;
create unique index event_registrations_active_unique
  on public.event_registrations (event_id, profile_id)
  where status <> 'cancelled';

create index event_registrations_event_status_idx on public.event_registrations (event_id, status);
create index checkin_scans_registration_idx on public.checkin_scans (registration_id);
create index event_check_cards_event_idx on public.event_check_cards (event_id);

-- ---------------------------------------------------------------------------
-- RLS for new tables
-- ---------------------------------------------------------------------------
alter table public.event_check_cards enable row level security;
alter table public.checkin_scans enable row level security;

revoke insert, update, delete on public.event_check_cards from authenticated, anon;
revoke insert, update, delete on public.checkin_scans from authenticated, anon;

create policy event_check_cards_select on public.event_check_cards
  for select to authenticated
  using (
    (select public.is_admin())
    or public.is_event_staff(event_id)
    or exists (
      select 1 from public.events e
      where e.id = event_id
        and e.status in ('published', 'registration_open', 'registration_closed', 'completed')
    )
  );

create policy event_check_cards_select_public_anon on public.event_check_cards
  for select to anon
  using (
    exists (
      select 1 from public.events e
      where e.id = event_id
        and e.status in ('published', 'registration_open', 'registration_closed', 'completed')
    )
  );

create policy checkin_scans_select on public.checkin_scans
  for select to authenticated
  using (
    exists (
      select 1 from public.event_registrations r
      where r.id = registration_id
        and (
          r.profile_id = (select auth.uid())
          or (select public.is_admin())
          or public.is_event_staff(r.event_id)
        )
    )
  );

-- ---------------------------------------------------------------------------
-- Fee helper (DB-02 replaces the body once payments exist)
-- ---------------------------------------------------------------------------
create or replace function public.registration_fee_cleared(p_registration_id uuid) returns boolean
language sql stable security definer set search_path = public as $$ select true $$;

-- ---------------------------------------------------------------------------
-- RPC: admin_save_event
-- ---------------------------------------------------------------------------
create or replace function public.admin_save_event(p_event_id uuid, p_payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_old public.events%rowtype;
  v_id uuid;
  v_created boolean := p_event_id is null;
  p jsonb := coalesce(p_payload, '{}'::jsonb);
  v_days jsonb;
  v_acts jsonb;
  v_cards jsonb;
  v_item jsonb;
  v_idx integer;
  v_day_ids uuid[] := '{}';
  v_row_id uuid;
  v_day_index integer;
  v_day_id uuid;
  v_slug text; v_title text; v_starts timestamptz; v_ends timestamptz;
  v_capacity integer; v_status public.event_status; v_prefix text;
  v_fee numeric(10,2); v_planning jsonb;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;
  if not public.is_admin() then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p) <> 'object' then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;

  if not v_created then
    select * into v_old from public.events where id = p_event_id for update;
    if not found then
      raise exception 'NOT_FOUND' using errcode = 'P0001';
    end if;
  end if;

  begin
    -- Keys present in the payload win; missing keys keep the stored value.
    v_slug := btrim(case when p ? 'slug' then p->>'slug' else v_old.slug end);
    v_title := btrim(case when p ? 'title' then p->>'title' else v_old.title end);
    v_starts := case when p ? 'starts_at' then (p->>'starts_at')::timestamptz else v_old.starts_at end;
    v_ends := case when p ? 'ends_at' then (p->>'ends_at')::timestamptz else v_old.ends_at end;
    v_capacity := case when p ? 'capacity' then (p->>'capacity')::integer else v_old.capacity end;
    v_status := coalesce(case when p ? 'status' then (p->>'status')::public.event_status else v_old.status end, 'draft');
    v_prefix := btrim(coalesce(case when p ? 'registration_prefix' then p->>'registration_prefix' else v_old.registration_prefix end, 'EMS'));
    v_fee := coalesce(case when p ? 'fee_amount' then (p->>'fee_amount')::numeric(10,2) else v_old.fee_amount end, 0);
    v_planning := coalesce(case when p ? 'planning' then p->'planning' else v_old.planning end, '{}'::jsonb);

    if v_slug is null or v_slug = '' or v_title is null or v_title = ''
       or v_starts is null or v_ends is null or v_ends < v_starts
       or v_capacity is null or v_capacity < 1
       or v_prefix = '' or v_fee < 0
       or jsonb_typeof(v_planning) <> 'object' then
      raise exception 'INVALID_INPUT' using errcode = 'P0001';
    end if;

    if v_created then
      insert into public.events (
        slug, title, description, location, starts_at, ends_at, capacity, status,
        registration_deadline, registration_prefix, fee_amount, payment_iban, planning, created_by
      ) values (
        v_slug, v_title, p->>'description', p->>'location', v_starts, v_ends, v_capacity, v_status,
        (p->>'registration_deadline')::timestamptz, v_prefix, v_fee, nullif(btrim(p->>'payment_iban'), ''),
        v_planning, v_uid
      )
      returning id into v_id;
    else
      v_id := p_event_id;
      update public.events set
        slug = v_slug,
        title = v_title,
        description = case when p ? 'description' then p->>'description' else description end,
        location = case when p ? 'location' then p->>'location' else location end,
        starts_at = v_starts,
        ends_at = v_ends,
        capacity = v_capacity,
        status = v_status,
        registration_deadline = case when p ? 'registration_deadline'
          then (p->>'registration_deadline')::timestamptz else registration_deadline end,
        registration_prefix = v_prefix,
        fee_amount = v_fee,
        payment_iban = case when p ? 'payment_iban'
          then nullif(btrim(p->>'payment_iban'), '') else payment_iban end,
        planning = v_planning
      where id = v_id;
    end if;

    -- ---------------- days ----------------
    v_days := coalesce(p->'days', '[]'::jsonb);
    v_acts := coalesce(p->'activities', '[]'::jsonb);
    v_cards := coalesce(p->'check_cards', '[]'::jsonb);
    if jsonb_typeof(v_days) <> 'array' or jsonb_typeof(v_acts) <> 'array'
       or jsonb_typeof(v_cards) <> 'array' or jsonb_array_length(v_days) < 1 then
      raise exception 'INVALID_INPUT' using errcode = 'P0001';
    end if;

    -- ids in the payload must belong to this event
    if exists (
      select 1 from jsonb_array_elements(v_days) d
      where d ? 'id' and d->>'id' is not null
        and not exists (select 1 from public.event_days x
                        where x.id = (d->>'id')::uuid and x.event_id = v_id)
    ) then
      raise exception 'INVALID_DAY' using errcode = 'P0001';
    end if;
    if exists (
      select 1 from jsonb_array_elements(v_acts) a
      where a ? 'id' and a->>'id' is not null
        and not exists (select 1 from public.event_activities x
                        where x.id = (a->>'id')::uuid and x.event_id = v_id)
    ) then
      raise exception 'INVALID_ACTIVITY' using errcode = 'P0001';
    end if;
    if exists (
      select 1 from jsonb_array_elements(v_cards) c
      where c ? 'id' and c->>'id' is not null
        and not exists (select 1 from public.event_check_cards x
                        where x.id = (c->>'id')::uuid and x.event_id = v_id)
    ) then
      raise exception 'INVALID_INPUT' using errcode = 'P0001';
    end if;

    -- rows missing from the payload: refuse if anything references them
    if exists (
      select 1 from public.event_activities x
      where x.event_id = v_id
        and x.id not in (select (a->>'id')::uuid from jsonb_array_elements(v_acts) a where a->>'id' is not null)
        and exists (select 1 from public.registration_selections s where s.event_activity_id = x.id)
    ) or exists (
      select 1 from public.event_days x
      where x.event_id = v_id
        and x.id not in (select (d->>'id')::uuid from jsonb_array_elements(v_days) d where d->>'id' is not null)
        and (exists (select 1 from public.registration_selections s where s.event_day_id = x.id)
             or exists (select 1 from public.event_attendance t where t.event_day_id = x.id)
             or exists (select 1 from public.checkin_scans c where c.event_day_id = x.id))
    ) or exists (
      select 1 from public.event_check_cards x
      where x.event_id = v_id
        and x.id not in (select (c->>'id')::uuid from jsonb_array_elements(v_cards) c where c->>'id' is not null)
        and exists (select 1 from public.checkin_scans c where c.check_card_id = x.id)
    ) then
      raise exception 'IN_USE' using errcode = 'P0001';
    end if;

    delete from public.event_activities x
     where x.event_id = v_id
       and x.id not in (select (a->>'id')::uuid from jsonb_array_elements(v_acts) a where a->>'id' is not null);
    -- detach kept activities from days about to be deleted (re-pointed below)
    update public.event_activities x set event_day_id = null
     where x.event_id = v_id
       and x.event_day_id in (
         select dd.id from public.event_days dd
          where dd.event_id = v_id
            and dd.id not in (select (d->>'id')::uuid from jsonb_array_elements(v_days) d where d->>'id' is not null));
    delete from public.event_days x
     where x.event_id = v_id
       and x.id not in (select (d->>'id')::uuid from jsonb_array_elements(v_days) d where d->>'id' is not null);
    delete from public.event_check_cards x
     where x.event_id = v_id
       and x.id not in (select (c->>'id')::uuid from jsonb_array_elements(v_cards) c where c->>'id' is not null);

    for v_item, v_idx in
      select value, (ordinality - 1)::integer from jsonb_array_elements(v_days) with ordinality
    loop
      if v_item->>'day_date' is null then
        raise exception 'INVALID_DAY' using errcode = 'P0001';
      end if;
      if v_item->>'id' is not null then
        v_row_id := (v_item->>'id')::uuid;
        update public.event_days set
          title = v_item->>'title',
          day_date = (v_item->>'day_date')::date,
          sort_order = coalesce((v_item->>'sort_order')::integer, v_idx)
        where id = v_row_id;
      else
        insert into public.event_days (event_id, title, day_date, sort_order)
        values (v_id, v_item->>'title', (v_item->>'day_date')::date,
                coalesce((v_item->>'sort_order')::integer, v_idx))
        returning id into v_row_id;
      end if;
      v_day_ids := v_day_ids || v_row_id;
    end loop;

    -- ---------------- activities ----------------
    for v_item, v_idx in
      select value, (ordinality - 1)::integer from jsonb_array_elements(v_acts) with ordinality
    loop
      if nullif(btrim(v_item->>'title'), '') is null then
        raise exception 'INVALID_ACTIVITY' using errcode = 'P0001';
      end if;
      v_day_index := (v_item->>'day_index')::integer;
      if v_day_index is null then
        v_day_id := null;
      elsif v_day_index < 0 or v_day_index >= coalesce(array_length(v_day_ids, 1), 0) then
        raise exception 'INVALID_ACTIVITY' using errcode = 'P0001';
      else
        v_day_id := v_day_ids[v_day_index + 1];
      end if;
      if v_item->>'id' is not null then
        update public.event_activities set
          event_day_id = v_day_id,
          title = btrim(v_item->>'title'),
          starts_at_label = v_item->>'starts_at_label',
          sort_order = coalesce((v_item->>'sort_order')::integer, v_idx)
        where id = (v_item->>'id')::uuid;
      else
        insert into public.event_activities (event_id, event_day_id, title, starts_at_label, sort_order)
        values (v_id, v_day_id, btrim(v_item->>'title'), v_item->>'starts_at_label',
                coalesce((v_item->>'sort_order')::integer, v_idx));
      end if;
    end loop;

    -- ---------------- check cards ----------------
    if jsonb_array_length(v_cards) = 0 then
      if not exists (select 1 from public.event_check_cards where event_id = v_id) then
        insert into public.event_check_cards (event_id, name, sort_order) values (v_id, 'Giriş', 0);
      end if;
    else
      for v_item, v_idx in
        select value, (ordinality - 1)::integer from jsonb_array_elements(v_cards) with ordinality
      loop
        if nullif(btrim(v_item->>'name'), '') is null then
          raise exception 'INVALID_INPUT' using errcode = 'P0001';
        end if;
        if v_item->>'id' is not null then
          update public.event_check_cards set
            name = btrim(v_item->>'name'),
            sort_order = coalesce((v_item->>'sort_order')::integer, v_idx)
          where id = (v_item->>'id')::uuid;
        else
          insert into public.event_check_cards (event_id, name, sort_order)
          values (v_id, btrim(v_item->>'name'), coalesce((v_item->>'sort_order')::integer, v_idx));
        end if;
      end loop;
    end if;

    -- surface deferred unique violations (card order) inside this block
    set constraints all immediate;
  exception
    when data_exception or unique_violation or check_violation or not_null_violation then
      raise exception 'INVALID_INPUT' using errcode = 'P0001', detail = sqlerrm;
  end;

  perform public._audit('event.save', 'event', v_id,
    jsonb_build_object('created', v_created, 'slug', v_slug, 'status', v_status));

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: register_for_event
-- ---------------------------------------------------------------------------
create or replace function public.register_for_event(
  p_event_id uuid,
  p_day_ids uuid[],
  p_activity_ids uuid[],
  p_logistics jsonb,
  p_token_hash text,
  p_token_encrypted text,
  p_manual_code text
)
returns public.event_registrations
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_event public.events%rowtype;
  v_reg public.event_registrations%rowtype;
  v_day_ids uuid[] := coalesce((select array_agg(distinct x) from unnest(p_day_ids) x where x is not null), '{}');
  v_act_ids uuid[] := coalesce((select array_agg(distinct x) from unnest(p_activity_ids) x where x is not null), '{}');
  v_manual text := upper(btrim(p_manual_code));
  v_seq integer;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.profiles where id = v_uid and role = 'student' and is_active
  ) then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;
  if nullif(btrim(p_token_hash), '') is null
     or v_manual is null or v_manual !~ '^EMS-[A-HJ-NP-Z2-9]{6}$'
     or (p_logistics is not null and jsonb_typeof(p_logistics) <> 'object') then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;

  -- Lock the event: serialises registrations so capacity and seq are exact.
  select * into v_event from public.events where id = p_event_id for update;
  if not found or v_event.status not in ('published', 'registration_open', 'registration_closed', 'completed') then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_event.status not in ('registration_open', 'published')
     or (v_event.registration_deadline is not null and now() > v_event.registration_deadline) then
    raise exception 'REGISTRATION_CLOSED' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.event_registrations
    where event_id = p_event_id and profile_id = v_uid and status <> 'cancelled'
  ) then
    raise exception 'ALREADY_REGISTERED' using errcode = 'P0001';
  end if;

  if v_event.capacity is not null and (
    select count(*) from public.event_registrations
    where event_id = p_event_id and status <> 'cancelled'
  ) >= v_event.capacity then
    raise exception 'EVENT_FULL' using errcode = 'P0001';
  end if;

  if exists (select 1 from public.event_days where event_id = p_event_id)
     and cardinality(v_day_ids) = 0 then
    raise exception 'DAY_REQUIRED' using errcode = 'P0001';
  end if;
  if (select count(*) from public.event_days where event_id = p_event_id and id = any(v_day_ids))
     <> cardinality(v_day_ids) then
    raise exception 'INVALID_DAY' using errcode = 'P0001';
  end if;
  if (select count(*) from public.event_activities where event_id = p_event_id and id = any(v_act_ids))
     <> cardinality(v_act_ids) then
    raise exception 'INVALID_ACTIVITY' using errcode = 'P0001';
  end if;

  -- registration_no is globally unique but numbered per event; events that
  -- share a prefix (default 'EMS') skip numbers another event already used.
  v_seq := v_event.registration_seq;
  loop
    v_seq := v_seq + 1;
    exit when not exists (
      select 1 from public.event_registrations
      where registration_no = v_event.registration_prefix || '-' || lpad(v_seq::text, 6, '0'));
  end loop;
  update public.events set registration_seq = v_seq where id = p_event_id;

  insert into public.event_registrations (
    event_id, profile_id, registration_no, logistics, checkin_token_hash,
    checkin_token_encrypted, manual_code, status
  ) values (
    p_event_id, v_uid,
    v_event.registration_prefix || '-' || lpad(v_seq::text, 6, '0'),
    coalesce(p_logistics, '{}'::jsonb),
    p_token_hash, p_token_encrypted, v_manual, 'confirmed'
  )
  returning * into v_reg;

  insert into public.registration_selections (registration_id, event_day_id)
  select v_reg.id, d from unnest(v_day_ids) d;
  insert into public.registration_selections (registration_id, event_activity_id)
  select v_reg.id, a from unnest(v_act_ids) a;

  perform public._audit('registration.create', 'registration', v_reg.id,
    jsonb_build_object('event_id', p_event_id, 'registration_no', v_reg.registration_no));

  return v_reg;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: cancel_registration
-- ---------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------
-- RPC: record_checkin (mirrors recordCheckIn in src/lib/demo/registrations-store.ts)
-- ---------------------------------------------------------------------------
create or replace function public.record_checkin(
  p_event_id uuid,
  p_token_hash text,
  p_manual_code text,
  p_day_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_hash text := nullif(btrim(p_token_hash), '');
  v_code text := nullif(upper(btrim(p_manual_code)), '');
  v_reg_id uuid;
  v_reg public.event_registrations%rowtype;
  v_event public.events%rowtype;
  v_day_id uuid := p_day_id;
  v_day_count integer;
  v_cards uuid[];
  v_total integer;
  v_index integer;
  v_card public.event_check_cards%rowtype;
  v_next_name text;
  v_scan public.checkin_scans%rowtype;
  v_duplicate boolean;
  v_completed boolean;
  v_checked_at timestamptz;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;
  if not public.is_event_staff(p_event_id) then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;
  if (v_hash is null) = (v_code is null) then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;

  select * into v_event from public.events where id = p_event_id;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  if v_hash is not null then
    select id into v_reg_id from public.event_registrations where checkin_token_hash = v_hash;
  else
    select id into v_reg_id from public.event_registrations where manual_code = v_code;
  end if;
  if v_reg_id is null then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  -- Lock the registration so concurrent scans of the same pass serialise.
  select * into v_reg from public.event_registrations where id = v_reg_id for update;
  if v_reg.event_id <> p_event_id then
    raise exception 'WRONG_EVENT' using errcode = 'P0001';
  end if;
  if v_reg.status = 'cancelled' then
    raise exception 'REGISTRATION_CANCELLED' using errcode = 'P0001';
  end if;
  -- 'pending' (not yet confirmed) is treated as not cleared, like the demo store.
  if v_reg.status <> 'confirmed' or not public.registration_fee_cleared(v_reg.id) then
    raise exception 'FEE_NOT_CLEARED' using errcode = 'P0001';
  end if;

  select count(*) into v_day_count from public.event_days where event_id = p_event_id;
  if v_day_id is null then
    if v_day_count = 1 then
      select id into v_day_id from public.event_days where event_id = p_event_id;
    elsif v_day_count > 1 then
      raise exception 'DAY_REQUIRED' using errcode = 'P0001';
    end if;
  elsif not exists (select 1 from public.event_days where id = v_day_id and event_id = p_event_id) then
    raise exception 'INVALID_DAY' using errcode = 'P0001';
  end if;

  -- Events always have at least one card (admin_save_event); default if none.
  if not exists (select 1 from public.event_check_cards where event_id = p_event_id) then
    insert into public.event_check_cards (event_id, name, sort_order) values (p_event_id, 'Giriş', 0);
  end if;
  select array_agg(id order by sort_order, id) into v_cards
    from public.event_check_cards where event_id = p_event_id;
  v_total := cardinality(v_cards);
  v_index := least(greatest(v_reg.check_card_index, 0), v_total);

  if v_index >= v_total then
    -- All cards done: report duplicate + completed with the last card.
    select * into v_card from public.event_check_cards where id = v_cards[v_total];
    select max(scanned_at) into v_checked_at from public.checkin_scans where registration_id = v_reg.id;
    v_duplicate := true;
    v_completed := true;
    v_next_name := null;
    v_checked_at := coalesce(v_checked_at, now());
  else
    select * into v_card from public.event_check_cards where id = v_cards[v_index + 1];
    select * into v_scan from public.checkin_scans
     where registration_id = v_reg.id and check_card_id = v_card.id;
    if found then
      v_duplicate := true;
      v_checked_at := v_scan.scanned_at;
    else
      v_duplicate := false;
      insert into public.checkin_scans (registration_id, check_card_id, event_day_id, scanned_by)
      values (v_reg.id, v_card.id, v_day_id, v_uid)
      returning scanned_at into v_checked_at;
      insert into public.event_attendance (registration_id, event_day_id, checked_in_by)
      values (v_reg.id, v_day_id, v_uid)
      on conflict do nothing;
    end if;
    v_index := v_index + 1;
    update public.event_registrations set check_card_index = v_index where id = v_reg.id;
    v_completed := v_index >= v_total;
    if not v_completed then
      select name into v_next_name from public.event_check_cards where id = v_cards[v_index + 1];
    end if;
  end if;

  perform public._audit('checkin.scan', 'registration', v_reg.id,
    jsonb_build_object('event_id', p_event_id, 'day_id', v_day_id, 'check_card_id', v_card.id,
                       'duplicate', v_duplicate, 'completed', v_completed));

  return jsonb_build_object(
    'duplicate', v_duplicate,
    'completed', v_completed,
    'registration_id', v_reg.id,
    'registration_no', v_reg.registration_no,
    'owner_name', (select full_name from public.profiles where id = v_reg.profile_id),
    'event_title', v_event.title,
    'day_id', v_day_id,
    'checked_in_at', v_checked_at,
    'check_card_id', v_card.id,
    'check_card_name', v_card.name,
    'next_check_card_name', v_next_name
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: event_seat_counts (anon + authenticated; public events only)
-- ---------------------------------------------------------------------------
create or replace function public.event_seat_counts(p_event_ids uuid[])
returns table (event_id uuid, registered_count integer)
language sql
stable
security definer
set search_path = public
as $$
  select e.id,
         (select count(*)::integer from public.event_registrations r
           where r.event_id = e.id and r.status <> 'cancelled')
    from public.events e
   where e.id = any(p_event_ids)
     and e.status in ('published', 'registration_open', 'registration_closed', 'completed')
$$;

-- ---------------------------------------------------------------------------
-- Function privileges (see 006 step 7): revoke defaults, grant explicitly.
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function public.current_role() to anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.is_staff() to anon, authenticated;
grant execute on function public.is_event_staff(uuid) to anon, authenticated;
grant execute on function public.event_seat_counts(uuid[]) to anon, authenticated;

grant execute on function public.log_audit(text, text, uuid, jsonb) to authenticated;
grant execute on function public.admin_set_user_role(uuid, public.app_role, boolean) to authenticated;
grant execute on function public.admin_save_event(uuid, jsonb) to authenticated;
grant execute on function public.register_for_event(uuid, uuid[], uuid[], jsonb, text, text, text) to authenticated;
grant execute on function public.cancel_registration(uuid) to authenticated;
grant execute on function public.record_checkin(uuid, text, text, uuid) to authenticated;
-- registration_fee_cleared, _audit and trigger functions: no grants (internal).
