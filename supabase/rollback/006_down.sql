-- Rollback for 006_security_hardening.sql (DB-01).
-- EMERGENCY USE ONLY, before real data exists: it RE-OPENS the security holes
-- that 006 closed (metadata role at signup, direct registration and audit
-- writes). After go-live, restore from backup instead (OPS-01).
-- Run 007_down.sql first.

begin;

-- ---------------------------------------------------------------------------
-- Functions added by 006
-- ---------------------------------------------------------------------------
drop function if exists public.admin_set_user_role(uuid, public.app_role, boolean);
drop function if exists public.log_audit(text, text, uuid, jsonb);
drop function if exists public._audit(text, text, uuid, jsonb);
drop index if exists public.audit_logs_target_idx;

-- handle_new_user as in 001
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', new.email),
    coalesce((new.raw_user_meta_data->>'role')::public.app_role, 'student')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

alter table public.profiles
  drop column if exists kvkk_consent_at,
  drop column if exists kvkk_consent_version;

-- ---------------------------------------------------------------------------
-- Policies added by 006
-- ---------------------------------------------------------------------------
drop policy if exists profiles_update_own on public.profiles;
drop policy if exists team_applications_admin_update on public.team_applications;
drop policy if exists events_select_public_anon on public.events;
drop policy if exists event_days_select_public_anon on public.event_days;
drop policy if exists event_activities_select_public_anon on public.event_activities;

-- ---------------------------------------------------------------------------
-- Policies as in 002 / 003 (unwrapped helper calls, dropped policies restored)
-- ---------------------------------------------------------------------------
drop policy if exists profiles_select_own_or_admin on public.profiles;
create policy profiles_select_own_or_admin on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

create policy profiles_update_own_or_admin on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (
    (id = auth.uid() and role = (select role from public.profiles p where p.id = auth.uid()))
    or public.is_admin()
  );

drop policy if exists events_select_visible on public.events;
create policy events_select_visible on public.events
  for select to authenticated
  using (
    public.is_admin()
    or public.is_event_staff(id)
    or status in ('published', 'registration_open', 'registration_closed', 'completed')
  );

drop policy if exists events_admin_write on public.events;
create policy events_admin_write on public.events
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists event_days_select on public.event_days;
create policy event_days_select on public.event_days
  for select to authenticated
  using (
    public.is_admin()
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
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists event_activities_select on public.event_activities;
create policy event_activities_select on public.event_activities
  for select to authenticated
  using (
    public.is_admin()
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
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists registrations_select on public.event_registrations;
create policy registrations_select on public.event_registrations
  for select to authenticated
  using (
    profile_id = auth.uid()
    or public.is_admin()
    or public.is_event_staff(event_id)
  );

create policy registrations_insert_own on public.event_registrations
  for insert to authenticated
  with check (
    profile_id = auth.uid()
    or public.is_admin()
  );

create policy registrations_update_own_or_admin on public.event_registrations
  for update to authenticated
  using (profile_id = auth.uid() or public.is_admin())
  with check (profile_id = auth.uid() or public.is_admin());

drop policy if exists registration_selections_select on public.registration_selections;
create policy registration_selections_select on public.registration_selections
  for select to authenticated
  using (
    exists (
      select 1 from public.event_registrations r
      where r.id = registration_id
        and (
          r.profile_id = auth.uid()
          or public.is_admin()
          or public.is_event_staff(r.event_id)
        )
    )
  );

create policy registration_selections_write_own on public.registration_selections
  for all to authenticated
  using (
    exists (
      select 1 from public.event_registrations r
      where r.id = registration_id
        and (r.profile_id = auth.uid() or public.is_admin())
    )
  )
  with check (
    exists (
      select 1 from public.event_registrations r
      where r.id = registration_id
        and (r.profile_id = auth.uid() or public.is_admin())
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
          r.profile_id = auth.uid()
          or public.is_admin()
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
        and (public.is_admin() or public.is_event_staff(r.event_id))
    )
  );

drop policy if exists staff_assignments_select on public.event_staff_assignments;
create policy staff_assignments_select on public.event_staff_assignments
  for select to authenticated
  using (
    public.is_admin()
    or profile_id = auth.uid()
  );

drop policy if exists staff_assignments_admin_write on public.event_staff_assignments;
create policy staff_assignments_admin_write on public.event_staff_assignments
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists audit_logs_admin_select on public.audit_logs;
create policy audit_logs_admin_select on public.audit_logs
  for select to authenticated
  using (public.is_admin());

create policy audit_logs_insert_authenticated on public.audit_logs
  for insert to authenticated
  with check (
    public.is_admin()
    or public.is_staff()
    or actor_id = auth.uid()
  );

drop policy if exists team_openings_read on public.team_openings;
create policy team_openings_read on public.team_openings
  for select to anon, authenticated
  using (is_open = true or public.is_admin());

drop policy if exists team_openings_admin_write on public.team_openings;
create policy team_openings_admin_write on public.team_openings
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists team_applications_read on public.team_applications;
create policy team_applications_read on public.team_applications
  for select to authenticated
  using (profile_id = auth.uid() or public.is_admin());

drop policy if exists team_applications_insert on public.team_applications;
create policy team_applications_insert on public.team_applications
  for insert to authenticated
  with check (
    profile_id = auth.uid()
    and exists (
      select 1 from public.team_openings opening
      where opening.id = opening_id and opening.is_open = true
    )
  );

-- ---------------------------------------------------------------------------
-- Grants back to the Supabase defaults
-- ---------------------------------------------------------------------------
grant insert, update, delete on public.profiles, public.event_registrations,
  public.registration_selections, public.audit_logs, public.team_applications
  to authenticated, anon;
grant execute on all functions in schema public to public, anon, authenticated;

commit;
