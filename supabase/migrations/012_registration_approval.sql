-- Email confirmation is followed by an admin approval before a student can use
-- authenticated areas. Existing active students and staff must re-verify;
-- admins stay active so there is always an approver.

alter table public.profiles
  add column if not exists registration_status text not null default 'approved',
  add column if not exists approval_code text,
  add column if not exists approved_at timestamptz,
  add column if not exists approved_by uuid references public.profiles (id) on delete set null;

do $$ begin
  alter table public.profiles
    add constraint profiles_registration_status_check
    check (registration_status in ('pending', 'approved'));
exception when duplicate_object then null;
end $$;

do $$ begin
  alter table public.profiles
    add constraint profiles_pending_inactive_check
    check (registration_status = 'approved' or is_active = false);
exception when duplicate_object then null;
end $$;

create unique index if not exists profiles_approval_code_unique_idx
  on public.profiles (approval_code)
  where approval_code is not null;

update public.profiles
   set registration_status = 'pending',
       approval_code = 'KU-' || upper(encode(extensions.gen_random_bytes(12), 'hex')),
       is_active = false,
       approved_at = null,
       approved_by = null
 where role in ('student', 'staff')
   and is_active = true;

create or replace function public.is_active_profile()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and is_active = true
      and registration_status = 'approved'
  )
$$;

revoke all on function public.is_active_profile() from public, anon;
grant execute on function public.is_active_profile() to authenticated, service_role;

create or replace function public.current_role()
returns public.app_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles
   where id = auth.uid() and is_active = true and registration_status = 'approved'
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and is_active = true
      and registration_status = 'approved'
      and role = 'admin'
  )
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and is_active = true
      and registration_status = 'approved'
      and role in ('staff', 'admin')
  )
$$;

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
      from public.event_staff_assignments esa
      join public.profiles p on p.id = esa.profile_id
      where esa.event_id = p_event_id
        and esa.profile_id = auth.uid()
        and p.is_active = true
        and p.registration_status = 'approved'
        and p.role in ('staff', 'admin')
    )
$$;

-- Self-owned rows remain visible only to fully approved users. Pending users
-- may read their own profile to render the restricted approval page.
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) and (select public.is_active_profile()))
  with check (id = (select auth.uid()) and (select public.is_active_profile()));

drop policy if exists registrations_select on public.event_registrations;
create policy registrations_select on public.event_registrations
  for select to authenticated
  using (
    (profile_id = (select auth.uid()) and (select public.is_active_profile()))
    or (select public.is_admin())
    or public.is_event_staff(event_id)
  );

drop policy if exists registration_selections_select on public.registration_selections;
create policy registration_selections_select on public.registration_selections
  for select to authenticated
  using (
    exists (
      select 1 from public.event_registrations r
      where r.id = registration_id
        and (
          (r.profile_id = (select auth.uid()) and (select public.is_active_profile()))
          or (select public.is_admin())
          or public.is_event_staff(r.event_id)
        )
    )
  );

drop policy if exists attendance_select on public.event_attendance;
create policy attendance_select on public.event_attendance
  for select to authenticated
  using (
    exists (
      select 1 from public.event_registrations r
      where r.id = registration_id
        and (
          (r.profile_id = (select auth.uid()) and (select public.is_active_profile()))
          or (select public.is_admin())
          or public.is_event_staff(r.event_id)
        )
    )
  );

drop policy if exists checkin_scans_select on public.checkin_scans;
create policy checkin_scans_select on public.checkin_scans
  for select to authenticated
  using (
    exists (
      select 1 from public.event_registrations r
      where r.id = registration_id
        and (
          (r.profile_id = (select auth.uid()) and (select public.is_active_profile()))
          or (select public.is_admin())
          or public.is_event_staff(r.event_id)
        )
    )
  );

drop policy if exists staff_assignments_select on public.event_staff_assignments;
create policy staff_assignments_select on public.event_staff_assignments
  for select to authenticated
  using (
    (select public.is_admin())
    or (profile_id = (select auth.uid()) and (select public.is_active_profile()))
  );

drop policy if exists team_applications_read on public.team_applications;
create policy team_applications_read on public.team_applications
  for select to authenticated
  using (
    (profile_id = (select auth.uid()) and (select public.is_active_profile()))
    or (select public.is_admin())
  );

drop policy if exists team_applications_insert on public.team_applications;
create policy team_applications_insert on public.team_applications
  for insert to authenticated
  with check (
    profile_id = (select auth.uid())
    and (select public.is_active_profile())
    and exists (
      select 1 from public.team_openings opening
      where opening.id = opening_id and opening.is_open = true
    )
  );

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_consent text := nullif(btrim(v_meta->>'kvkk_consent_version'), '');
begin
  -- Public signups are always pending students; never trust role/status metadata.
  insert into public.profiles (
    id, email, full_name, student_no, department, class_year, phone,
    role, is_active, registration_status, approval_code,
    kvkk_consent_version, kvkk_consent_at
  )
  values (
    new.id,
    new.email,
    coalesce(nullif(btrim(v_meta->>'full_name'), ''), new.email),
    nullif(btrim(v_meta->>'student_no'), ''),
    nullif(btrim(v_meta->>'department'), ''),
    nullif(btrim(v_meta->>'class_year'), ''),
    nullif(btrim(v_meta->>'phone'), ''),
    'student',
    false,
    'pending',
    'KU-' || upper(encode(extensions.gen_random_bytes(12), 'hex')),
    v_consent,
    case when v_consent is not null then now() end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create or replace function public.approve_pending_registration(
  p_code text,
  p_actor_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
begin
  if p_actor_id is null or p_code is null or p_code !~ '^KU-[A-F0-9]{24}$' then
    raise exception 'INVALID_APPROVAL_CODE' using errcode = 'P0001';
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
     set registration_status = 'approved',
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
    jsonb_build_object('registration_status', 'approved')
  );

  return jsonb_build_object(
    'id', v_profile.id,
    'full_name', v_profile.full_name,
    'student_no', v_profile.student_no
  );
end;
$$;

revoke all on function public.approve_pending_registration(text, uuid) from public, anon, authenticated;
grant execute on function public.approve_pending_registration(text, uuid) to service_role;

-- These owner-only RPCs predate the approval gate and can mutate a user's
-- records without going through RLS. Keep their existing implementations
-- private and expose guarded wrappers to authenticated clients.
alter function public.cancel_registration(uuid) rename to cancel_registration_pending_guard;
revoke all on function public.cancel_registration_pending_guard(uuid)
  from public, anon, authenticated, service_role;

create function public.cancel_registration(p_registration_id uuid)
returns public.event_registrations
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;
  if not public.is_active_profile() and not public.is_admin() then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;
  return public.cancel_registration_pending_guard(p_registration_id);
end;
$$;
revoke all on function public.cancel_registration(uuid) from public, anon, authenticated, service_role;
grant execute on function public.cancel_registration(uuid) to authenticated;

alter function public.submit_payment_claim(uuid, text, text, text, jsonb, boolean, boolean, boolean, text, text)
  rename to submit_payment_claim_pending_guard;
revoke all on function public.submit_payment_claim_pending_guard(uuid, text, text, text, jsonb, boolean, boolean, boolean, text, text)
  from public, anon, authenticated, service_role;

create function public.submit_payment_claim(
  p_registration_id uuid,
  p_receipt_path text,
  p_file_name text,
  p_mime text,
  p_ocr jsonb,
  p_code_matched boolean,
  p_amount_matched boolean,
  p_iban_matched boolean,
  p_confidence text,
  p_extract_method text
)
returns public.payment_claims
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;
  if not public.is_active_profile() then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;
  return public.submit_payment_claim_pending_guard(
    p_registration_id, p_receipt_path, p_file_name, p_mime, p_ocr,
    p_code_matched, p_amount_matched, p_iban_matched, p_confidence, p_extract_method
  );
end;
$$;
revoke all on function public.submit_payment_claim(uuid, text, text, text, jsonb, boolean, boolean, boolean, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.submit_payment_claim(uuid, text, text, text, jsonb, boolean, boolean, boolean, text, text)
  to authenticated;

alter function public.cancel_payment_claim(uuid) rename to cancel_payment_claim_pending_guard;
revoke all on function public.cancel_payment_claim_pending_guard(uuid)
  from public, anon, authenticated, service_role;

create function public.cancel_payment_claim(p_claim_id uuid)
returns public.payment_claims
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;
  if not public.is_active_profile() then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;
  return public.cancel_payment_claim_pending_guard(p_claim_id);
end;
$$;
revoke all on function public.cancel_payment_claim(uuid) from public, anon, authenticated, service_role;
grant execute on function public.cancel_payment_claim(uuid) to authenticated;

drop policy if exists payments_select on public.payments;
create policy payments_select on public.payments
  for select to authenticated
  using (
    (select public.is_admin())
    or public.is_event_staff(event_id)
    or exists (
      select 1 from public.event_registrations r
      where r.id = registration_id
        and r.profile_id = (select auth.uid())
        and (select public.is_active_profile())
    )
  );

drop policy if exists payment_claims_select on public.payment_claims;
create policy payment_claims_select on public.payment_claims
  for select to authenticated
  using (
    (submitted_by = (select auth.uid()) and (select public.is_active_profile()))
    or (select public.is_admin())
  );

drop policy if exists cash_handoffs_select on public.cash_handoffs;
create policy cash_handoffs_select on public.cash_handoffs
  for select to authenticated
  using (
    (created_by = (select auth.uid()) and (select public.is_active_profile()))
    or (select public.is_admin())
    or exists (
      select 1 from public.payments p
      where p.id = payment_id and public.is_event_staff(p.event_id)
    )
  );

drop policy if exists custody_transfers_select on public.custody_transfers;
create policy custody_transfers_select on public.custody_transfers
  for select to authenticated
  using (
    (select public.is_admin())
    or ((from_profile_id = (select auth.uid()) or to_profile_id = (select auth.uid()))
        and (select public.is_active_profile()))
    or public.is_event_staff(event_id)
  );

drop policy if exists notification_preferences_select_own on public.notification_preferences;
create policy notification_preferences_select_own on public.notification_preferences
  for select to authenticated
  using (
    (profile_id = (select auth.uid()) and (select public.is_active_profile()))
    or (select public.is_admin())
  );

drop policy if exists notification_preferences_insert_own on public.notification_preferences;
create policy notification_preferences_insert_own on public.notification_preferences
  for insert to authenticated
  with check (
    profile_id = (select auth.uid())
    and (select public.is_active_profile())
    and suppressed_at is null
    and suppressed_reason is null
  );

drop policy if exists notification_preferences_update_own on public.notification_preferences;
create policy notification_preferences_update_own on public.notification_preferences
  for update to authenticated
  using (profile_id = (select auth.uid()) and (select public.is_active_profile()))
  with check (profile_id = (select auth.uid()) and (select public.is_active_profile()));

drop policy if exists receipts_select_own_or_admin on storage.objects;
create policy receipts_select_own_or_admin on storage.objects
  for select to authenticated
  using (
    bucket_id = 'receipts'
    and (
      ((storage.foldername(name))[1] = (select auth.uid())::text and (select public.is_active_profile()))
      or (select public.is_admin())
    )
  );

drop policy if exists receipts_insert_own on storage.objects;
create policy receipts_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'receipts'
    and (select public.is_active_profile())
    and public.receipt_upload_allowed(name)
  );
