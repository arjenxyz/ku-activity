-- Undo 012. Use only before production data exists.

drop function if exists public.admin_approve_account_by_code(text);
drop index if exists public.profiles_pending_approval_idx;

-- Restore the profile bootstrap and role RPC from migration 006.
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

drop table if exists public.account_approval_tokens;
alter table public.profiles
  drop constraint if exists profiles_approval_status_check;
alter table public.profiles
  drop column if exists approval_status;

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
