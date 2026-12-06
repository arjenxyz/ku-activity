-- 010: sponsors and public team roster; audit triggers for sponsor/team tables (DB-02)
--
-- Replaces the in-memory stores in src/lib/sponsors/sponsors-store.ts and
-- src/lib/team/members-store.ts. Everyone reads active rows; admins read all
-- rows and write. Every insert/update/delete on sponsors, team_members,
-- team_openings and team_applications writes an audit row:
-- sponsor.*, team_member.*, team_opening.*, team_application.*
-- (* = insert | update | delete).
--
-- Rollback: supabase/rollback/010_down.sql

create table public.sponsors (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 120),
  url text check (url is null or url ~* '^https?://'),
  logo_url text,
  blurb text,
  about text,
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.team_members (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references public.profiles(id) on delete set null,
  name text not null,
  handle text,
  role_title text,
  about text,
  image_url text,
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index sponsors_active_sort_idx on public.sponsors (active, sort_order);
create index team_members_active_sort_idx on public.team_members (active, sort_order);
create index team_members_profile_idx on public.team_members (profile_id);

create trigger sponsors_set_updated_at
  before update on public.sponsors
  for each row execute function public.set_updated_at();
create trigger team_members_set_updated_at
  before update on public.team_members
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.sponsors enable row level security;
alter table public.team_members enable row level security;

revoke insert, update, delete, truncate on public.sponsors, public.team_members from anon;
revoke truncate on public.sponsors, public.team_members from authenticated;
grant select on public.sponsors, public.team_members to anon, authenticated;

create policy sponsors_select on public.sponsors
  for select to anon, authenticated
  using (active or (select public.is_admin()));

create policy sponsors_admin_write on public.sponsors
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy team_members_select on public.team_members
  for select to anon, authenticated
  using (active or (select public.is_admin()));

create policy team_members_admin_write on public.team_members
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- Audit trigger: action = <TG_ARGV[0]>.<insert|update|delete>.
-- Metadata holds only column names that changed, plus status for
-- applications, never free text written by students.
-- ---------------------------------------------------------------------------
create or replace function public._audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prefix text := tg_argv[0];
  v_row jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_meta jsonb := '{}'::jsonb;
begin
  if tg_op = 'UPDATE' then
    v_meta := jsonb_build_object('changed', coalesce((
      select jsonb_agg(n.key order by n.key)
        from jsonb_each(to_jsonb(new)) n
       where n.key <> 'updated_at'
         and n.value is distinct from (to_jsonb(old) -> n.key)), '[]'::jsonb));
  end if;
  if v_row ? 'status' then
    v_meta := v_meta || jsonb_build_object('status', v_row->'status');
  end if;
  if v_row ? 'name' and v_prefix = 'sponsor' then
    v_meta := v_meta || jsonb_build_object('name', v_row->'name');
  end if;
  if v_row ? 'opening_id' then
    v_meta := v_meta || jsonb_build_object('opening_id', v_row->'opening_id');
  end if;

  perform public._audit(v_prefix || '.' || lower(tg_op), v_prefix, (v_row->>'id')::uuid, v_meta);
  return null;
end;
$$;

create trigger sponsors_audit
  after insert or update or delete on public.sponsors
  for each row execute function public._audit_row_change('sponsor');
create trigger team_members_audit
  after insert or update or delete on public.team_members
  for each row execute function public._audit_row_change('team_member');
create trigger team_openings_audit
  after insert or update or delete on public.team_openings
  for each row execute function public._audit_row_change('team_opening');
create trigger team_applications_audit
  after insert or update or delete on public.team_applications
  for each row execute function public._audit_row_change('team_application');

revoke execute on function public._audit_row_change() from public, anon, authenticated;
