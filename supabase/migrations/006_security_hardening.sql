-- 006: security hardening (DB-01)
--
-- Closes the privilege-escalation and RLS holes in migrations 001 to 005:
--   * signup can no longer pick its own role (handle_new_user ignores metadata.role)
--   * users can update only harmless profile columns; role/is_active change via RPC
--   * no direct writes to registrations, selections or audit logs
--   * admins can update team application status
--   * helper calls in policies are wrapped in (select ...) so they run once per query
--   * anonymous visitors can read publicly visible events
--   * EXECUTE on functions is revoked from PUBLIC/anon and granted explicitly
--   * KVKK consent is recorded at signup
--
-- Error convention: raise exception '<CODE>' using errcode = 'P0001'.
-- Rollback: supabase/rollback/006_down.sql

-- ---------------------------------------------------------------------------
-- 1 + 8. Profile bootstrap: role is always 'student'; KVKK consent columns
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists kvkk_consent_at timestamptz,
  add column if not exists kvkk_consent_version text;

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
  -- Never read a role from metadata: anyone can set it at signup.
  insert into public.profiles (
    id, email, full_name, student_no, department, class_year, phone,
    role, kvkk_consent_version, kvkk_consent_at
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
    v_consent,
    case when v_consent is not null then now() end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Audit: internal writer + role-gated public wrapper
-- ---------------------------------------------------------------------------
-- Action names (contract for AUD-01): event.save, event.delete,
-- registration.create, registration.cancel, checkin.scan,
-- profile.role_change, report.export. DB-02 adds payment/cash/custody/
-- staff/sponsor/team actions.

drop policy if exists audit_logs_insert_authenticated on public.audit_logs;
revoke insert, update, delete on public.audit_logs from authenticated, anon;

create index if not exists audit_logs_target_idx
  on public.audit_logs (target_type, target_id);

-- Internal: no EXECUTE grant to anyone. Called only by other security definer
-- functions and triggers, so student-initiated actions are logged too.
create or replace function public._audit(
  p_action text,
  p_target_type text,
  p_target_id uuid,
  p_metadata jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.audit_logs (actor_id, action, target_type, target_id, metadata)
  values (
    (select p.id from public.profiles p where p.id = auth.uid()),
    p_action,
    p_target_type,
    p_target_id,
    coalesce(p_metadata, '{}'::jsonb)
  );
end;
$$;

-- Public: lets the app record staff/admin actions such as report exports.
create or replace function public.log_audit(
  p_action text,
  p_target_type text,
  p_target_id uuid,
  p_metadata jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;
  if not public.is_staff() then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;
  if p_action is null or btrim(p_action) = '' then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;
  perform public._audit(p_action, p_target_type, p_target_id, p_metadata);
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Profiles: column-limited self update; role/is_active via admin RPC
-- ---------------------------------------------------------------------------
drop policy if exists profiles_update_own_or_admin on public.profiles;
drop policy if exists profiles_update_own on public.profiles;

revoke insert, update, delete on public.profiles from authenticated, anon;
grant update (full_name, department, class_year, phone) on public.profiles to authenticated;

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create or replace function public.admin_set_user_role(
  p_user_id uuid,
  p_role public.app_role,
  p_is_active boolean
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_old public.profiles%rowtype;
  v_new public.profiles%rowtype;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;
  if not public.is_admin() then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  select * into v_old from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  -- An admin cannot demote or deactivate themselves (avoids locking everyone out).
  if p_user_id = v_uid
     and ((p_role is not null and p_role <> 'admin')
          or (p_is_active is not null and p_is_active = false)) then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  update public.profiles
     set role = coalesce(p_role, role),
         is_active = coalesce(p_is_active, is_active)
   where id = p_user_id
  returning * into v_new;

  if v_new.role is distinct from v_old.role
     or v_new.is_active is distinct from v_old.is_active then
    perform public._audit(
      'profile.role_change', 'profile', p_user_id,
      jsonb_build_object(
        'old_role', v_old.role, 'new_role', v_new.role,
        'old_is_active', v_old.is_active, 'new_is_active', v_new.is_active
      )
    );
  end if;

  return v_new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Registrations: no direct writes (RPCs in 007)
-- ---------------------------------------------------------------------------
drop policy if exists registrations_insert_own on public.event_registrations;
drop policy if exists registrations_update_own_or_admin on public.event_registrations;
drop policy if exists registration_selections_write_own on public.registration_selections;

revoke insert, update, delete on public.event_registrations from authenticated, anon;
revoke insert, update, delete on public.registration_selections from authenticated, anon;

-- ---------------------------------------------------------------------------
-- 5. team_applications: admins may update status (nothing else)
-- ---------------------------------------------------------------------------
revoke update on public.team_applications from authenticated, anon;
grant update (status) on public.team_applications to authenticated;

drop policy if exists team_applications_admin_update on public.team_applications;
create policy team_applications_admin_update on public.team_applications
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- 6. Recreate existing policies with helper calls wrapped in (select ...)
--    Same meaning as 002/003.
-- ---------------------------------------------------------------------------

-- profiles
drop policy if exists profiles_select_own_or_admin on public.profiles;
create policy profiles_select_own_or_admin on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

-- events
drop policy if exists events_select_visible on public.events;
create policy events_select_visible on public.events
  for select to authenticated
  using (
    (select public.is_admin())
    or public.is_event_staff(id)
    or status in ('published', 'registration_open', 'registration_closed', 'completed')
  );

drop policy if exists events_admin_write on public.events;
create policy events_admin_write on public.events
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- event_days
drop policy if exists event_days_select on public.event_days;
create policy event_days_select on public.event_days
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

drop policy if exists event_days_admin_write on public.event_days;
create policy event_days_admin_write on public.event_days
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- event_activities
drop policy if exists event_activities_select on public.event_activities;
create policy event_activities_select on public.event_activities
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

drop policy if exists event_activities_admin_write on public.event_activities;
create policy event_activities_admin_write on public.event_activities
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- event_registrations (select only)
drop policy if exists registrations_select on public.event_registrations;
create policy registrations_select on public.event_registrations
  for select to authenticated
  using (
    profile_id = (select auth.uid())
    or (select public.is_admin())
    or public.is_event_staff(event_id)
  );

-- registration_selections (select only)
drop policy if exists registration_selections_select on public.registration_selections;
create policy registration_selections_select on public.registration_selections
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

-- event_attendance
drop policy if exists attendance_select on public.event_attendance;
create policy attendance_select on public.event_attendance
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

drop policy if exists attendance_insert_staff on public.event_attendance;
create policy attendance_insert_staff on public.event_attendance
  for insert to authenticated
  with check (
    exists (
      select 1 from public.event_registrations r
      where r.id = registration_id
        and ((select public.is_admin()) or public.is_event_staff(r.event_id))
    )
  );

-- event_staff_assignments
drop policy if exists staff_assignments_select on public.event_staff_assignments;
create policy staff_assignments_select on public.event_staff_assignments
  for select to authenticated
  using ((select public.is_admin()) or profile_id = (select auth.uid()));

drop policy if exists staff_assignments_admin_write on public.event_staff_assignments;
create policy staff_assignments_admin_write on public.event_staff_assignments
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- audit_logs (select only)
drop policy if exists audit_logs_admin_select on public.audit_logs;
create policy audit_logs_admin_select on public.audit_logs
  for select to authenticated
  using ((select public.is_admin()));

-- team_openings
drop policy if exists team_openings_read on public.team_openings;
create policy team_openings_read on public.team_openings
  for select to anon, authenticated
  using (is_open = true or (select public.is_admin()));

drop policy if exists team_openings_admin_write on public.team_openings;
create policy team_openings_admin_write on public.team_openings
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- team_applications
drop policy if exists team_applications_read on public.team_applications;
create policy team_applications_read on public.team_applications
  for select to authenticated
  using (profile_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists team_applications_insert on public.team_applications;
create policy team_applications_insert on public.team_applications
  for insert to authenticated
  with check (
    profile_id = (select auth.uid())
    and exists (
      select 1 from public.team_openings opening
      where opening.id = opening_id and opening.is_open = true
    )
  );

-- ---------------------------------------------------------------------------
-- 9. Public (anon) read of visible events, days and activities
-- ---------------------------------------------------------------------------
drop policy if exists events_select_public_anon on public.events;
create policy events_select_public_anon on public.events
  for select to anon
  using (status in ('published', 'registration_open', 'registration_closed', 'completed'));

drop policy if exists event_days_select_public_anon on public.event_days;
create policy event_days_select_public_anon on public.event_days
  for select to anon
  using (
    exists (
      select 1 from public.events e
      where e.id = event_id
        and e.status in ('published', 'registration_open', 'registration_closed', 'completed')
    )
  );

drop policy if exists event_activities_select_public_anon on public.event_activities;
create policy event_activities_select_public_anon on public.event_activities
  for select to anon
  using (
    exists (
      select 1 from public.events e
      where e.id = event_id
        and e.status in ('published', 'registration_open', 'registration_closed', 'completed')
    )
  );

-- ---------------------------------------------------------------------------
-- 7. Function privileges: revoke the defaults, grant explicitly.
--    Trigger functions (handle_new_user, set_updated_at) and _audit get no
--    grants: triggers do not need EXECUTE to fire.
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function public.current_role() to anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.is_staff() to anon, authenticated;
grant execute on function public.is_event_staff(uuid) to anon, authenticated;

grant execute on function public.log_audit(text, text, uuid, jsonb) to authenticated;
grant execute on function public.admin_set_user_role(uuid, public.app_role, boolean) to authenticated;
