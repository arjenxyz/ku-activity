-- Account onboarding: confirm the e-mail first, then an admin approves the account
-- by scanning the user's short-lived QR or entering its code.

alter table public.profiles
  add column if not exists approval_status text not null default 'approved';

alter table public.profiles
  drop constraint if exists profiles_approval_status_check;
alter table public.profiles
  add constraint profiles_approval_status_check
  check (approval_status in ('pending', 'approved'));

create index if not exists profiles_pending_approval_idx
  on public.profiles (created_at)
  where approval_status = 'pending' and is_active = false;

create table if not exists public.account_approval_tokens (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null
);
alter table public.account_approval_tokens enable row level security;
revoke all on public.account_approval_tokens from public, anon, authenticated;
grant all on public.account_approval_tokens to service_role;

-- Existing inactive profiles are treated as waiting for the same second step.
-- They remain inactive until an admin explicitly scans their code.
update public.profiles
   set approval_status = 'pending'
 where not is_active and approval_status = 'approved';

-- Existing active profiles keep their access. New accounts enter the approval
-- step from the auth.users trigger below.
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
    role, approval_status, is_active, kvkk_consent_version, kvkk_consent_at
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
    'pending',
    false,
    v_consent,
    case when v_consent is not null then now() end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Keep manual admin reactivation consistent with the explicit approval state.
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
         is_active = coalesce(p_is_active, is_active),
         approval_status = case when p_is_active is true then 'approved' else approval_status end
   where id = p_user_id
  returning * into v_new;

  if p_is_active is true then
    delete from public.account_approval_tokens where profile_id = p_user_id;
  end if;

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

-- Admin-only, single-use approval. The raw QR code is never stored in the database.
create or replace function public.admin_approve_account_by_code(p_code_hash text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_token public.account_approval_tokens%rowtype;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;
  if not public.is_admin() then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  select * into v_token
    from public.account_approval_tokens
   where token_hash = p_code_hash
   for update;

  if not found or v_token.expires_at <= now() then
    raise exception 'INVALID_OR_EXPIRED_CODE' using errcode = 'P0001';
  end if;

  select * into v_profile
    from public.profiles
   where id = v_token.profile_id
     and approval_status = 'pending'
     and not is_active
   for update;
  if not found then
    raise exception 'INVALID_OR_EXPIRED_CODE' using errcode = 'P0001';
  end if;

  delete from public.account_approval_tokens where profile_id = v_profile.id;

  update public.profiles
     set approval_status = 'approved',
         is_active = true
   where id = v_profile.id;

  perform public._audit(
    'profile.approve', 'profile', v_profile.id,
    jsonb_build_object('approval_method', 'qr_or_code')
  );

  return jsonb_build_object(
    'id', v_profile.id,
    'full_name', v_profile.full_name,
    'email', v_profile.email
  );
end;
$$;

revoke execute on function public.admin_approve_account_by_code(text) from public, anon;
grant execute on function public.admin_approve_account_by_code(text) to authenticated;
