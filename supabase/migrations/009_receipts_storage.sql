-- 009: storage buckets and policies for receipts and public assets (DB-02)
--
-- receipts       private, 4 MB, PDF/JPEG/PNG/WebP. Object names are
--                <profile_id>/<registration_id>/<file>. A student can upload
--                only into their own folder, for their own active
--                registration whose payment is still 'pending' or 'rejected'.
--                That stops direct uploads that skip the API. Read: folder
--                owner or admin (the app serves receipts through signed URLs).
--                No update; delete is admin only.
-- public-assets  public, 2 MB, JPEG/PNG/WebP (sponsor logos, team photos).
--                SVG is left out on purpose: it can carry script. Anyone
--                reads; only admins write.
--
-- Rollback: supabase/rollback/009_down.sql

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('receipts', 'receipts', false, 4194304,
   array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']),
  ('public-assets', 'public-assets', true, 2097152,
   array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- True when the caller may upload object p_name into 'receipts'.
create or replace function public.receipt_upload_allowed(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_folders text[] := storage.foldername(p_name);
begin
  if v_uid is null or p_name is null or position('..' in p_name) > 0
     or coalesce(array_length(v_folders, 1), 0) <> 2
     or v_folders[1] is distinct from v_uid::text
     or v_folders[2] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return exists (
    select 1
      from public.event_registrations r
      join public.payments p on p.registration_id = r.id
     where r.id = v_folders[2]::uuid
       and r.profile_id = v_uid
       and r.status <> 'cancelled'
       and p.status in ('pending', 'rejected')
  );
end;
$$;

revoke execute on function public.receipt_upload_allowed(text) from public, anon, authenticated;
grant execute on function public.receipt_upload_allowed(text) to authenticated;

-- ---------------------------------------------------------------------------
-- receipts
-- ---------------------------------------------------------------------------
drop policy if exists receipts_insert_own on storage.objects;
create policy receipts_insert_own on storage.objects
  for insert to authenticated
  with check (bucket_id = 'receipts' and public.receipt_upload_allowed(name));

drop policy if exists receipts_select_own_or_admin on storage.objects;
create policy receipts_select_own_or_admin on storage.objects
  for select to authenticated
  using (
    bucket_id = 'receipts'
    and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.is_admin()))
  );

drop policy if exists receipts_delete_admin on storage.objects;
create policy receipts_delete_admin on storage.objects
  for delete to authenticated
  using (bucket_id = 'receipts' and (select public.is_admin()));

-- ---------------------------------------------------------------------------
-- public-assets
-- ---------------------------------------------------------------------------
drop policy if exists public_assets_select on storage.objects;
create policy public_assets_select on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'public-assets');

drop policy if exists public_assets_insert_admin on storage.objects;
create policy public_assets_insert_admin on storage.objects
  for insert to authenticated
  with check (bucket_id = 'public-assets' and (select public.is_admin()));

drop policy if exists public_assets_update_admin on storage.objects;
create policy public_assets_update_admin on storage.objects
  for update to authenticated
  using (bucket_id = 'public-assets' and (select public.is_admin()))
  with check (bucket_id = 'public-assets' and (select public.is_admin()));

drop policy if exists public_assets_delete_admin on storage.objects;
create policy public_assets_delete_admin on storage.objects
  for delete to authenticated
  using (bucket_id = 'public-assets' and (select public.is_admin()));
