-- Rollback for 007_events_registrations_checkin.sql (DB-01).
-- EMERGENCY USE ONLY, before real data exists. It deletes check cards, scans
-- and the new event/registration columns. After go-live, restore from backup
-- instead (OPS-01). Run this BEFORE 006_down.sql.

begin;

drop function if exists public.event_seat_counts(uuid[]);
drop function if exists public.record_checkin(uuid, text, text, uuid);
drop function if exists public.cancel_registration(uuid);
drop function if exists public.register_for_event(uuid, uuid[], uuid[], jsonb, text, text, text);
drop function if exists public.admin_save_event(uuid, jsonb);
drop function if exists public.registration_fee_cleared(uuid);

drop table if exists public.checkin_scans;
drop table if exists public.event_check_cards;

drop index if exists public.event_registrations_event_status_idx;
drop index if exists public.event_registrations_active_unique;
-- Fails if a student has a cancelled and an active registration for one event;
-- delete the cancelled row first in that case.
alter table public.event_registrations
  add constraint event_registrations_event_id_profile_id_key unique (event_id, profile_id);

alter table public.event_registrations
  drop column if exists manual_code,
  drop column if exists check_card_index,
  drop column if exists cancelled_at;

alter table public.event_activities drop column if exists starts_at_label;

alter table public.events
  drop column if exists slug,
  drop column if exists registration_prefix,
  drop column if exists registration_seq,
  drop column if exists fee_amount,
  drop column if exists payment_iban,
  drop column if exists planning;

commit;
