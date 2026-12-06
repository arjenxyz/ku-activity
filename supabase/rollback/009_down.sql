-- Rollback for 009_receipts_storage.sql (DB-02).
-- EMERGENCY USE ONLY. Empty both buckets first (Storage API or dashboard):
-- a bucket that still holds objects cannot be deleted. Run before 008_down.sql.

begin;

drop policy if exists public_assets_delete_admin on storage.objects;
drop policy if exists public_assets_update_admin on storage.objects;
drop policy if exists public_assets_insert_admin on storage.objects;
drop policy if exists public_assets_select on storage.objects;
drop policy if exists receipts_delete_admin on storage.objects;
drop policy if exists receipts_select_own_or_admin on storage.objects;
drop policy if exists receipts_insert_own on storage.objects;

drop function if exists public.receipt_upload_allowed(text);

delete from storage.buckets where id in ('receipts', 'public-assets');

commit;
