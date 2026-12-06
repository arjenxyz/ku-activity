-- Rollback for 011_notifications.sql (e-posta bildirimleri).
-- Deletes the outbox history and everyone's notification preferences.

begin;

drop trigger if exists events_notify_delete on public.events;
drop trigger if exists events_notify_update on public.events;
drop trigger if exists payments_notify_update on public.payments;
drop trigger if exists event_registrations_notify_update on public.event_registrations;
drop trigger if exists event_registrations_notify_insert on public.event_registrations;

drop function if exists public.suppress_email_address(text, text);
drop function if exists public.finish_notification(uuid, text, text, boolean);
drop function if exists public.claim_notifications(integer);
drop function if exists public.enqueue_due_notifications();
drop function if exists public._notify_event_delete();
drop function if exists public._notify_event_update();
drop function if exists public._notify_payment_update();
drop function if exists public._notify_registration_update();
drop function if exists public._notify_registration_insert();
drop function if exists public._cancel_pending_notifications(uuid, text[], text);
drop function if exists public._enqueue_notification(text, uuid, text, jsonb, uuid, uuid, uuid, timestamptz, smallint);
drop function if exists public._notification_event_json(public.events);

drop table if exists public.notification_outbox;
drop table if exists public.notification_preferences;

commit;
