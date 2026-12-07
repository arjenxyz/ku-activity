-- Rollback for 014_automation.sql (otomasyon motoru).
-- Çalıştırma kayıtları, kancalar, hız sayaçları ve genel ayarlar silinir.
-- ops_alert ve sonradan eklenen (011 listesinde olmayan) türlerdeki outbox satırları silinir;
-- sonra 011'in check constraint'i geri gelir.
-- Not: 015+ migration'ları (WAIT-01 vb.) automation_hooks'a satır ekliyorsa önce onları geri alın.

begin;

drop function if exists public.run_maintenance();
drop function if exists public.ops_usage();
drop function if exists public._storage_usage();
drop function if exists public.log_automation_run(text, boolean, jsonb, timestamptz);
drop function if exists public.notification_send_budget();
drop function if exists public.rate_limit_hit(text, integer, integer);
drop function if exists public._setting_bigint(text, bigint);

drop table if exists public.rate_limits;
drop table if exists public.automation_hooks;
drop table if exists public.automation_runs;
drop table if exists public.app_settings;

alter table public.events
  drop column if exists status_override,
  drop column if exists auto_complete,
  drop column if exists payment_deadline_hours;

-- 011'deki hâli (sessiz mod kontrolü olmadan)
create or replace function public._enqueue_notification(
  p_kind text,
  p_profile_id uuid,
  p_dedupe_key text,
  p_payload jsonb,
  p_event_id uuid default null,
  p_registration_id uuid default null,
  p_payment_id uuid default null,
  p_send_after timestamptz default now(),
  p_priority smallint default 5
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_profile_id is null then
    return;
  end if;
  insert into public.notification_outbox (
    kind, profile_id, event_id, registration_id, payment_id,
    dedupe_key, payload, send_after, priority
  ) values (
    p_kind, p_profile_id, p_event_id, p_registration_id, p_payment_id,
    p_dedupe_key, coalesce(p_payload, '{}'::jsonb), coalesce(p_send_after, now()), p_priority
  )
  on conflict (dedupe_key) do nothing;
end;
$$;

alter table public.notification_outbox drop constraint if exists notification_outbox_kind_fkey;
delete from public.notification_outbox where kind not in (
  'registration_confirmed', 'payment_due', 'payment_reminder', 'payment_confirmed',
  'payment_rejected', 'payment_waived', 'registration_cancelled', 'refund_completed',
  'event_reminder_24h', 'event_reminder_2h', 'event_changed', 'event_cancelled',
  'waitlist_seat_open');
alter table public.notification_outbox add constraint notification_outbox_kind_check check (kind in (
  'registration_confirmed', 'payment_due', 'payment_reminder', 'payment_confirmed',
  'payment_rejected', 'payment_waived', 'registration_cancelled', 'refund_completed',
  'event_reminder_24h', 'event_reminder_2h', 'event_changed', 'event_cancelled',
  'waitlist_seat_open'));
drop table if exists public.notification_kinds;

drop function if exists public._automation_now();

commit;
