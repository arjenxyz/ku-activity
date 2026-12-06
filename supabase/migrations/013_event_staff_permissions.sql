-- Event staff are selected by an admin during account approval. They own one
-- active event and can manage that event plus explicitly delegated staff.

drop function public.approve_pending_registration(text, uuid);

create function public.approve_pending_registration(
  p_code text,
  p_actor_id uuid,
  p_role public.app_role
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
begin
  if p_actor_id is null or p_code is null or p_code !~ '^KU-[A-F0-9]{24}$'
     or p_role is null
     or p_role not in ('student', 'staff') then
    raise exception 'INVALID_APPROVAL_INPUT' using errcode = 'P0001';
  end if;

  select * into v_profile
    from public.profiles
   where approval_code = p_code
     and registration_status = 'pending'
   for update;

  if not found then
    raise exception 'INVALID_APPROVAL_CODE' using errcode = 'P0001';
  end if;

  update public.profiles
     set role = p_role,
         registration_status = 'approved',
         is_active = true,
         approval_code = null,
         approved_at = now(),
         approved_by = p_actor_id
   where id = v_profile.id;

  insert into public.audit_logs (actor_id, action, target_type, target_id, metadata)
  values (
    p_actor_id,
    'profile.approval',
    'profile',
    v_profile.id,
    jsonb_build_object('registration_status', 'approved', 'role', p_role)
  );

  return jsonb_build_object(
    'id', v_profile.id,
    'full_name', v_profile.full_name,
    'student_no', v_profile.student_no,
    'role', p_role
  );
end;
$$;

revoke all on function public.approve_pending_registration(text, uuid, public.app_role)
  from public, anon, authenticated;
grant execute on function public.approve_pending_registration(text, uuid, public.app_role)
  to service_role;

create or replace function public.is_event_owner(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.events e
      join public.profiles p on p.id = e.created_by
     where e.id = p_event_id
       and e.created_by = auth.uid()
       and p.role = 'staff'
       and p.is_active = true
       and p.registration_status = 'approved'
  )
$$;
revoke all on function public.is_event_owner(uuid) from public, anon, authenticated;

create or replace function public.list_my_staff_event_ids()
returns table (event_id uuid)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.profiles
     where id = auth.uid() and role = 'staff'
       and is_active = true and registration_status = 'approved'
  ) then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  return query
    select distinct e.id
      from public.events e
     where e.created_by = auth.uid()
        or exists (
          select 1 from public.event_staff_assignments esa
           where esa.event_id = e.id and esa.profile_id = auth.uid()
        )
     order by e.id;
end;
$$;
revoke all on function public.list_my_staff_event_ids() from public, anon;
grant execute on function public.list_my_staff_event_ids() to authenticated;

create or replace function public.is_event_staff(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin()
    or exists (
      select 1
      from public.events e
      join public.profiles p on p.id = e.created_by
      where e.id = p_event_id
        and e.created_by = auth.uid()
        and p.role = 'staff'
        and p.is_active = true
        and p.registration_status = 'approved'
    )
    or exists (
      select 1
      from public.event_staff_assignments esa
      join public.profiles p on p.id = esa.profile_id
      where esa.event_id = p_event_id
        and esa.profile_id = auth.uid()
        and p.is_active = true
        and p.registration_status = 'approved'
        and p.role = 'staff'
    )
$$;

create or replace function public.staff_set_event_status(
  p_event_id uuid,
  p_status public.event_status
)
returns public.events
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.events%rowtype;
begin
  if auth.uid() is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;
  if p_status is null then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;
  if not public.is_admin() then
    perform 1
      from public.profiles
     where id = auth.uid()
       and role = 'staff'
       and is_active = true
       and registration_status = 'approved'
     for update;
    if not found then
      raise exception 'FORBIDDEN' using errcode = 'P0001';
    end if;
  end if;

  select * into v_event
    from public.events
   where id = p_event_id
   for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if not public.is_admin() and not public.is_event_owner(p_event_id) then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;
  if not public.is_admin() and p_status <> 'archived' and exists (
    select 1
      from public.events
     where created_by = auth.uid()
       and id <> p_event_id
       and ends_at > now()
       and status <> 'archived'
  ) then
    raise exception 'ACTIVE_EVENT_LIMIT' using errcode = 'P0001';
  end if;

  update public.events set status = p_status where id = p_event_id
  returning * into v_event;
  perform public._audit('event.status', 'event', p_event_id,
    jsonb_build_object('status', p_status));
  return v_event;
end;
$$;

revoke all on function public.staff_set_event_status(uuid, public.event_status)
  from public, anon;
grant execute on function public.staff_set_event_status(uuid, public.event_status)
  to authenticated;

create or replace function public.list_event_staff(p_event_id uuid)
returns table (profile_id uuid, full_name text, assigned_at timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;
  if not public.is_admin() and not public.is_event_owner(p_event_id) then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  return query
    select p.id, p.full_name, esa.assigned_at
      from public.event_staff_assignments esa
      join public.profiles p on p.id = esa.profile_id
     where esa.event_id = p_event_id
       and p.role = 'staff'
       and p.is_active = true
       and p.registration_status = 'approved'
     order by esa.assigned_at, p.full_name;
end;
$$;

create or replace function public.list_assignable_event_staff(p_event_id uuid)
returns table (profile_id uuid, full_name text)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;
  if not public.is_admin() and not public.is_event_owner(p_event_id) then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  return query
    select p.id, p.full_name
      from public.profiles p
     where p.role = 'staff'
       and p.is_active = true
       and p.registration_status = 'approved'
       and p.id <> (select e.created_by from public.events e where e.id = p_event_id)
       and not exists (
         select 1 from public.event_staff_assignments esa
         where esa.event_id = p_event_id and esa.profile_id = p.id
       )
     order by p.full_name;
end;
$$;

create or replace function public.assign_event_staff(p_event_id uuid, p_profile_id uuid)
returns public.event_staff_assignments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_assignment public.event_staff_assignments%rowtype;
begin
  if auth.uid() is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;
  if not public.is_admin() and not public.is_event_owner(p_event_id) then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.profiles
    where id = p_profile_id and role = 'staff'
      and is_active = true and registration_status = 'approved'
  ) then
    raise exception 'INVALID_STAFF' using errcode = 'P0001';
  end if;

  insert into public.event_staff_assignments (event_id, profile_id, assigned_by)
  values (p_event_id, p_profile_id, auth.uid())
  returning * into v_assignment;
  return v_assignment;
exception
  when unique_violation then
    raise exception 'ALREADY_ASSIGNED' using errcode = 'P0001';
end;
$$;

create or replace function public.remove_event_staff(p_event_id uuid, p_profile_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;
  if not public.is_admin() and not public.is_event_owner(p_event_id) then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  delete from public.event_staff_assignments
   where event_id = p_event_id and profile_id = p_profile_id;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
end;
$$;

revoke all on function public.list_event_staff(uuid),
  public.list_assignable_event_staff(uuid),
  public.assign_event_staff(uuid, uuid),
  public.remove_event_staff(uuid, uuid)
  from public, anon;
grant execute on function public.list_event_staff(uuid),
  public.list_assignable_event_staff(uuid),
  public.assign_event_staff(uuid, uuid),
  public.remove_event_staff(uuid, uuid)
  to authenticated;

create function public.staff_save_event(p_event_id uuid, p_payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_admin boolean := public.is_admin();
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
  if not v_admin then
    perform 1 from public.profiles
     where id = v_uid and role = 'staff' and is_active = true
       and registration_status = 'approved'
     for update;
    if not found then
      raise exception 'FORBIDDEN' using errcode = 'P0001';
    end if;
    if not v_created then
      select * into v_old from public.events where id = p_event_id for update;
      if not found then
        raise exception 'NOT_FOUND' using errcode = 'P0001';
      end if;
      if not public.is_event_owner(p_event_id) then
        raise exception 'FORBIDDEN' using errcode = 'P0001';
      end if;
    end if;
  end if;
  if jsonb_typeof(p) <> 'object' then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;

  if not v_created and v_old.id is null then
    select * into v_old from public.events where id = p_event_id for update;
    if not found then
      raise exception 'NOT_FOUND' using errcode = 'P0001';
    end if;
  end if;

  begin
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

    if not v_admin and v_status <> 'archived'
       and v_ends > now() and exists (
         select 1 from public.events
          where created_by = v_uid
            and id is distinct from p_event_id
            and ends_at > now()
            and status <> 'archived'
       ) then
      raise exception 'ACTIVE_EVENT_LIMIT' using errcode = 'P0001';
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

    v_days := coalesce(p->'days', '[]'::jsonb);
    v_acts := coalesce(p->'activities', '[]'::jsonb);
    v_cards := coalesce(p->'check_cards', '[]'::jsonb);
    if jsonb_typeof(v_days) <> 'array' or jsonb_typeof(v_acts) <> 'array'
       or jsonb_typeof(v_cards) <> 'array' or jsonb_array_length(v_days) < 1 then
      raise exception 'INVALID_INPUT' using errcode = 'P0001';
    end if;

    if exists (
      select 1 from jsonb_array_elements(v_days) d
      where d ? 'id' and d->>'id' is not null
        and not exists (select 1 from public.event_days x where x.id = (d->>'id')::uuid and x.event_id = v_id)
    ) then
      raise exception 'INVALID_DAY' using errcode = 'P0001';
    end if;
    if exists (
      select 1 from jsonb_array_elements(v_acts) a
      where a ? 'id' and a->>'id' is not null
        and not exists (select 1 from public.event_activities x where x.id = (a->>'id')::uuid and x.event_id = v_id)
    ) then
      raise exception 'INVALID_ACTIVITY' using errcode = 'P0001';
    end if;
    if exists (
      select 1 from jsonb_array_elements(v_cards) c
      where c ? 'id' and c->>'id' is not null
        and not exists (select 1 from public.event_check_cards x where x.id = (c->>'id')::uuid and x.event_id = v_id)
    ) then
      raise exception 'INVALID_INPUT' using errcode = 'P0001';
    end if;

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

    set constraints all immediate;
  exception
    when data_exception or unique_violation or check_violation or not_null_violation then
      raise exception 'INVALID_INPUT' using errcode = 'P0001', detail = sqlerrm;
  end;

  perform public._audit('event.save', 'event', v_id,
    jsonb_build_object('created', v_created, 'slug', v_slug, 'status', v_status,
                       'owner_id', case when v_created then v_uid else v_old.created_by end));
  return v_id;
end;
$$;

revoke all on function public.staff_save_event(uuid, jsonb) from public, anon;
grant execute on function public.staff_save_event(uuid, jsonb) to authenticated;

create or replace function public.receipt_read_allowed(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_folders text[] := storage.foldername(p_name);
begin
  if auth.uid() is null or p_name is null
     or coalesce(array_length(v_folders, 1), 0) <> 2
     or v_folders[2] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;

  return exists (
    select 1
      from public.payment_claims c
      join public.payments p on p.id = c.payment_id
     where c.receipt_path = p_name
       and c.payment_id in (
         select pay.id
           from public.payments pay
          where pay.registration_id = v_folders[2]::uuid
            and public.is_event_staff(pay.event_id)
       )
  );
end;
$$;
revoke all on function public.receipt_read_allowed(text) from public, anon;
grant execute on function public.receipt_read_allowed(text) to authenticated;

drop policy if exists payment_claims_select on public.payment_claims;
create policy payment_claims_select on public.payment_claims
  for select to authenticated
  using (
    (submitted_by = (select auth.uid()) and (select public.is_active_profile()))
    or (select public.is_admin())
    or exists (
      select 1
        from public.payments p
       where p.id = payment_id
         and public.is_event_staff(p.event_id)
    )
  );

drop policy if exists receipts_select_own_or_admin on storage.objects;
create policy receipts_select_own_or_admin on storage.objects
  for select to authenticated
  using (
    bucket_id = 'receipts'
    and (
      (
        (storage.foldername(name))[1] = (select auth.uid())::text
        and (select public.is_active_profile())
      )
      or (select public.is_admin())
      or public.receipt_read_allowed(name)
    )
  );

create or replace function public.list_staff_payment_claims(p_event_id uuid)
returns table (
  claim_id uuid,
  event_id uuid,
  registration_no text,
  participant_name text,
  amount_due numeric,
  receipt_path text,
  receipt_file_name text,
  receipt_mime text,
  ocr jsonb,
  code_matched boolean,
  amount_matched boolean,
  iban_matched boolean,
  confidence text,
  extract_method text,
  status text,
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid,
  review_note text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;
  if not public.is_event_staff(p_event_id) then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  return query
    select c.id, p.event_id, r.registration_no, pr.full_name, p.amount_due,
           c.receipt_path, c.receipt_file_name, c.receipt_mime, c.ocr,
           c.code_matched, c.amount_matched, c.iban_matched, c.confidence,
           c.extract_method, c.status, c.submitted_at, c.reviewed_at,
           c.reviewed_by, c.review_note
      from public.payment_claims c
      join public.payments p on p.id = c.payment_id
      join public.event_registrations r on r.id = p.registration_id
      join public.profiles pr on pr.id = r.profile_id
     where p.event_id = p_event_id
     order by c.submitted_at desc;
end;
$$;
revoke all on function public.list_staff_payment_claims(uuid) from public, anon;
grant execute on function public.list_staff_payment_claims(uuid) to authenticated;

create or replace function public.review_payment_claim(
  p_claim_id uuid,
  p_approve boolean,
  p_note text,
  p_disclaimer_ack boolean
)
returns public.payment_claims
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_claim public.payment_claims%rowtype;
  v_pay public.payments%rowtype;
  v_note text := btrim(coalesce(p_note, ''));
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;
  if p_approve is null then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;
  if p_approve and p_disclaimer_ack is distinct from true then
    raise exception 'DISCLAIMER_REQUIRED' using errcode = 'P0001';
  end if;
  if not p_approve and v_note = '' then
    raise exception 'NOTE_REQUIRED' using errcode = 'P0001';
  end if;

  select * into v_claim
    from public.payment_claims
   where id = p_claim_id;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  select * into v_pay
    from public.payments
   where id = v_claim.payment_id
   for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if not public.is_admin() and not public.is_event_staff(v_pay.event_id) then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  select * into v_claim
    from public.payment_claims
   where id = p_claim_id
   for update;
  if v_claim.status <> 'awaiting_review' then
    raise exception 'ALREADY_REVIEWED' using errcode = 'P0001';
  end if;

  update public.payment_claims
     set status = case when p_approve then 'approved' else 'rejected' end,
         reviewed_by = v_uid,
         reviewed_at = now(),
         review_note = v_note,
         disclaimer_ack = coalesce(p_disclaimer_ack, false)
   where id = p_claim_id
  returning * into v_claim;

  if p_approve then
    update public.payments
       set status = 'paid', amount_paid = amount_due, method = 'transfer', custodian_id = v_uid
     where id = v_pay.id;
  else
    update public.payments
       set status = 'rejected', note = v_note
     where id = v_pay.id;
  end if;

  perform public._audit('payment.claim_review', 'payment_claim', v_claim.id,
    jsonb_build_object('payment_id', v_pay.id, 'event_id', v_pay.event_id,
                       'approved', p_approve, 'amount', v_pay.amount_due));
  return v_claim;
end;
$$;

create or replace function public.waive_payment(p_payment_id uuid, p_note text)
returns public.payments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_pay public.payments%rowtype;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;

  select * into v_pay
    from public.payments
   where id = p_payment_id
   for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if not public.is_admin() and not public.is_event_staff(v_pay.event_id) then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;
  if v_pay.status = 'waived' then
    return v_pay;
  end if;
  if v_pay.status = 'paid' then
    raise exception 'ALREADY_PAID' using errcode = 'P0001';
  end if;

  update public.payment_claims
     set status = 'cancelled'
   where payment_id = v_pay.id and status = 'awaiting_review';

  update public.payments
     set status = 'waived', note = btrim(coalesce(p_note, ''))
   where id = p_payment_id
  returning * into v_pay;

  perform public._audit('payment.waive', 'payment', v_pay.id,
    jsonb_build_object('event_id', v_pay.event_id, 'registration_id', v_pay.registration_id,
                       'amount_due', v_pay.amount_due));
  return v_pay;
end;
$$;
