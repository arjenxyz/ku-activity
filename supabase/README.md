# Supabase — Etkinlik Yönetim Sistemi

## Important

- Apply these migrations to a **new empty** Supabase project.

## Apply

1. Create a new Supabase project.
2. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`.
3. Run in order:
   - `migrations/001_event_foundation.sql`
   - `migrations/002_rls_policies.sql`
   - `migrations/003_team_openings.sql`
   - `migrations/004_registration_token_status.sql`
   - `migrations/005_team_application_details.sql`
   - `migrations/006_security_hardening.sql`
   - `migrations/007_events_registrations_checkin.sql`
   - `migrations/008_payments.sql`
   - `migrations/009_receipts_storage.sql`
   - `migrations/010_sponsors_team.sql`
   - `migrations/011_notifications.sql` (e-posta bildirimleri, bkz. `docs/email-notifications.md`)
   - `migrations/012_registration_approval.sql` (e-posta doğrulamasından sonra admin kaydı onaylar)
   - `migrations/013_event_staff_permissions.sql` (onay sırasında öğrenci/görevli rolü, etkinlik görevlisi izinleri)
4. Local development only: `seed.sql` (two demo events, five sponsors; no users). Never run it on production.

Do not apply anything to the hosted project until the pull request is reviewed and approved.

## Promote an admin

Every signup is a `student`; the `role` key in signup metadata is ignored (006).
Promote the **first** admin from the SQL editor (runs as the database owner):

```sql
update public.profiles
set role = 'admin'
where email = 'your-admin@example.com';
```

After that, new accounts remain inactive until an admin approves the registration and chooses `student` or
`staff`. Admins continue to manage existing roles through `admin_set_user_role(p_user_id, p_role, p_is_active)`.
An admin cannot demote or deactivate themselves.

## Registration approval and event staff (012, 013)

- Email confirmation does not activate a new account. The profile remains pending and can access only its
  approval status/code screen until an admin approves it.
- The admin approval RPC is service-role-only. The server verifies the admin session, then calls
  `approve_pending_registration(p_code, p_actor_id, p_role)` with `student` or `staff`; the one-time code is
  consumed and the selected role is applied atomically.
- An approved event-staff lead can own one event whose end time is in the future and whose status is not
  `archived`. They may publish/manage that event directly; there is no second event-approval queue. They can
  add/remove approved event staff only on their own event. Assigned staff receive event-scoped operations,
  but cannot edit the event or manage its team.
- `staff_save_event(p_event_id, p_payload)` and `staff_set_event_status(p_event_id, p_status)` enforce ownership
  and the one-active-event limit in the database. `is_event_staff(event_id)` includes the approved event owner
  and active approved assignments; event-scoped payment and check-in RPCs use this helper.

## Contract for app code (006, 007)

Writes to registrations, selections, check-in scans, check cards and audit logs happen only through these
`security definer` RPCs (granted to `authenticated` unless noted):

| RPC | Who | Notes |
| --- | --- | --- |
| `admin_set_user_role(p_user_id, p_role, p_is_active)` | admin | `null` keeps the current value; audit `profile.role_change` |
| `log_audit(p_action, p_target_type, p_target_id, p_metadata)` | staff, admin | for app-side actions such as `report.export` |
| `admin_save_event(p_event_id, p_payload)` | admin | `p_event_id` null creates; payload keys missing on update keep stored values; audit `event.save` |
| `register_for_event(p_event_id, p_day_ids, p_activity_ids, p_logistics, p_token_hash, p_token_encrypted, p_manual_code)` | active student | audit `registration.create` |
| `cancel_registration(p_registration_id)` | owner before deadline, admin any time | repeat call returns the cancelled row; audit `registration.cancel` |
| `record_checkin(p_event_id, p_token_hash, p_manual_code, p_day_id)` | `is_event_staff(event)` | pass exactly one of hash / manual code; audit `checkin.scan` |
| `event_seat_counts(p_event_ids)` | anon, authenticated | public events only |

Internal (no grants): `_audit(...)` (called by RPCs and triggers), `registration_fee_cleared(uuid)` (DB-02 replaces its body),
trigger functions. `anon` can execute only `event_seat_counts`, `is_admin`, `is_staff`, `is_event_staff`, `current_role`.

Errors are raised as `raise exception '<CODE>' using errcode = 'P0001'` with one of: `UNAUTHORIZED`, `FORBIDDEN`,
`NOT_FOUND`, `REGISTRATION_CLOSED`, `EVENT_FULL`, `ALREADY_REGISTERED`, `DAY_REQUIRED`, `INVALID_DAY`,
`INVALID_ACTIVITY`, `DEADLINE_PASSED`, `WRONG_EVENT`, `REGISTRATION_CANCELLED`, `FEE_NOT_CLEARED`, `IN_USE`,
`INVALID_INPUT`.

Behaviour worth knowing (differences from or additions to the DB-01 spec):

- `register_for_event` checks `ALREADY_REGISTERED` before `EVENT_FULL`, so a registered student retrying on a full
  event is told they are already registered. Draft and archived events return `NOT_FOUND`; `registration_closed` and
  `completed` events, or a passed deadline, return `REGISTRATION_CLOSED`. A `null` deadline means no deadline. A `null`
  capacity (only possible for rows not written by `admin_save_event`) means unlimited.
- `p_manual_code` is required and must match `EMS-[A-HJ-NP-Z2-9]{6}` (case-insensitive); otherwise `INVALID_INPUT`.
- `registration_no` is unique across all events but numbered per event. Events that share a prefix (the default is
  `EMS`) skip numbers another event already used, so numbers within one event can have gaps.
- `record_checkin`: a `pending` registration is refused with `FEE_NOT_CLEARED` (the demo store refused it too). With no
  day given and more than one event day, it raises `DAY_REQUIRED`. An event with no check cards gets a `Giriş` card on
  first scan. Duplicate scans are audited too, with `duplicate: true` in the metadata.
- `admin_save_event`: cast errors, slug clashes and duplicate day dates come back as `INVALID_INPUT` (the database
  message is in the error detail). An `id` in `days`/`activities`/`check_cards` that is not this event's raises
  `INVALID_DAY` / `INVALID_ACTIVITY` / `INVALID_INPUT`. `day_index` is the 0-based position in the payload's `days`.
  The `(event_id, sort_order)` unique constraint on check cards is deferrable so cards can be reordered.
- `cancel_registration` by someone who is neither owner nor admin raises `FORBIDDEN`.
- Function EXECUTE is revoked from `public`, `anon` **and** `authenticated`, then granted explicitly, so trigger
  functions and `_audit` are not callable by signed-in users either.

## Tests

See `tests/README.md`. `tests/006_007_rls.sql` runs in a transaction and rolls back.

## Rollback

`rollback/007_down.sql` then `rollback/006_down.sql` undo 007 and 006. Use them only before real data exists; `006_down`
re-opens the security holes. After go-live, recover by restoring a backup.

## Security notes

- QR check-in: store only `checkin_token_hash`; never put PII or guessable IDs in QR.
- Never expose `SUPABASE_SERVICE_ROLE_KEY` to the browser.

## Contract for app code (008 to 010, DB-02)

### Tables and views

| Object | Read access (RLS) | Writes |
| --- | --- | --- |
| `payments` (one per registration on a paid event, created by trigger) | owner of the registration, admin, `is_event_staff(event_id)` | RPCs only |
| `payment_claims` (receipt submissions) | submitter, admin, assigned event staff for that event | RPCs only |
| `cash_handoffs` | creator, admin, event staff | RPCs only |
| `custody_transfers` | admin, sender, receiver, event staff | RPCs only |
| `event_participants` view (`security_invoker`) | whatever RLS on the base tables allows; one row per non-cancelled registration | none |
| `sponsors`, `team_members` | `anon` and `authenticated`: active rows; admin: all | admin, directly through RLS |

Staff cannot read other users' `profiles`, so in `event_participants` they get rows with `null` names and contact
data. Staff screens use `event_participants_staff(event_id)` instead (names, no phone/email/student number).

`payments.payment_code` is `<registration_prefix>-XXXX` (alphabet without 0/O/1/I). `payments.refund_status` is
`none | pending | refunded`. Reports and custody totals must leave out `refund_status = 'refunded'`.

### RPCs (`security definer`, granted to `authenticated` only)

| RPC | Who | Notes |
| --- | --- | --- |
| `submit_payment_claim(p_registration_id, p_receipt_path, p_file_name, p_mime, p_ocr, p_code_matched, p_amount_matched, p_iban_matched, p_confidence, p_extract_method)` | registration owner | path must start with `<uid>/<registration_id>/`; payment must be `pending` or `rejected`; sets `claimed` (never `paid`); audit `payment.claim_submit` |
| `cancel_payment_claim(p_claim_id)` | submitter | `awaiting_review` → `cancelled`, payment back to `pending`; repeat call returns the row; audit `payment.claim_cancel` |
| `review_payment_claim(p_claim_id, p_approve, p_note, p_disclaimer_ack)` | admin or assigned event staff | approve needs the disclaimer, reject needs a note; approve sets `paid`, `amount_paid = amount_due`, `custodian_id = reviewer`; audit `payment.claim_review` |
| `create_cash_handoff(p_registration_id, p_token_hash)` | registration owner | amount = due − paid, valid 15 minutes; audit `cash.handoff_create` |
| `accept_cash_handoff(p_token_hash)` → jsonb | `is_event_staff` | single use; sets `paid`, `cash`, `custodian_id = caller`; cancels an open transfer claim; returns the `event_participants` row (snake_case keys); audit `cash.accept` |
| `create_custody_transfer(p_event_id, p_amount, p_channel, p_note, p_token_hash)` | event staff or admin | `channel` is `cash` or `bank_transfer`; audit `custody.create` |
| `complete_custody_transfer(p_token_hash)` | event staff or admin, not the sender | moves the sender's `paid`/`partial`, non-refunded payments of that event to the caller; audit `custody.complete` |
| `waive_payment(p_payment_id, p_note)` | admin or assigned event staff | not for `paid`; cancels an open claim; repeat call returns the row; audit `payment.waive` |
| `mark_payment_refunded(p_payment_id, p_note)` | admin | needs `refund_status = 'pending'` and a note; repeat call returns the row; audit `payment.refund` |
| `event_participants_staff(p_event_id)` | `is_event_staff` | names and payment state, no contact data |
| `event_custody_holdings(p_event_id)` | `is_event_staff` | per custodian: amount, payment count; refunded money excluded |
| `admin_delete_event(p_event_id)` | admin | refused with `HAS_PAYMENTS` once any payment has `amount_paid > 0`; audit `event.delete` |
| `cancel_registration(p_registration_id)` (replaced) | owner before deadline, admin any time | students get `PAYMENT_LOCKED` when the payment is `claimed`, `paid`, `partial` or has money on it; cancelling closes an open claim; when money was paid it sets `refund_status = 'pending'` |
| `receipt_upload_allowed(p_name)` | storage policy helper | true only for the caller's own folder and own unpaid registration |

`registration_fee_cleared(uuid)` (internal, used by `record_checkin`) is now: the payment is `paid` or `waived`; with
no payment row, only when the event's fee is 0.

Triggers: payment row on registration (paid events); `FEE_LOCKED` when `events.fee_amount` changes while a
non-cancelled registration exists; `staff.assign` / `staff.unassign` on `event_staff_assignments`;
`sponsor.*`, `team_member.*`, `team_opening.*`, `team_application.*` (`insert|update|delete`) on those tables. Team
audit metadata holds changed column names and status only, never applicant text.

### Storage (009)

- `receipts`: private, 4 MB, PDF/JPEG/PNG/WebP. Object name `<uid>/<registration_id>/<file>`. Insert only into the
  caller's folder for their own active registration whose payment is `pending` or `rejected`. Read: folder owner,
  admin, or staff assigned to the matching event. No update. Delete: admin.
- `public-assets`: public, 2 MB, JPEG/PNG/WebP (no SVG, which can carry script). Read: everyone. Write: admin.

### Error codes

All codes (DB-01 and DB-02): `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `REGISTRATION_CLOSED`, `EVENT_FULL`,
`ALREADY_REGISTERED`, `DAY_REQUIRED`, `INVALID_DAY`, `INVALID_ACTIVITY`, `DEADLINE_PASSED`, `WRONG_EVENT`,
`REGISTRATION_CANCELLED`, `FEE_NOT_CLEARED`, `IN_USE`, `INVALID_INPUT`, `FEE_LOCKED`, `PAYMENT_LOCKED`, `CLAIM_OPEN`,
`ALREADY_REVIEWED`, `DISCLAIMER_REQUIRED`, `NOTE_REQUIRED`, `ALREADY_PAID`, `TOKEN_USED`, `TOKEN_EXPIRED`,
`SAME_PERSON`, `HAS_PAYMENTS`. `FEE_LOCKED`, `PAYMENT_LOCKED` and `HAS_PAYMENTS` carry a Turkish hint for the UI.

### Differences from the DB-02 spec

- `submit_payment_claim`: no payment row → `NOT_FOUND`; cancelled registration → `REGISTRATION_CANCELLED`; payment
  `paid`/`waived`/`partial` → `ALREADY_PAID`; mime, confidence and extract method are validated (`INVALID_INPUT`).
- `create_cash_handoff`: a payment under review (`claimed`) → `CLAIM_OPEN`; cancelled registration →
  `REGISTRATION_CANCELLED`.
- `accept_cash_handoff`: `ALREADY_PAID` if the payment was paid or waived meanwhile; `REGISTRATION_CANCELLED` too.
- Students also get `PAYMENT_LOCKED` when `amount_paid > 0` on any status; a refund is marked pending whenever a
  cancelled registration had money paid (only an admin can reach that case).
- `complete_custody_transfer`: a transfer that is no longer `pending` → `TOKEN_USED`. The transfer `amount` is what the
  sender declares; it is not checked against their holdings.
- Event deletion cascades to staff assignments, so it also writes `staff.unassign` rows.
- `seed.sql` blanks people's names and contacts from the demo planning data.
- `src/types/database.ts` is the CLI output as is (current CLI versions print it unformatted).

## Tests (008 to 010)

`tests/008_010_payments_rls.sql` needs migrations 001 to 010 and, besides the auth stub in `tests/README.md`, this
storage stub (run it right after the auth stub):

```sql
create schema storage;
create table storage.buckets (id text primary key, name text not null unique, owner uuid, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[], created_at timestamptz default now(), updated_at timestamptz default now());
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id),
  name text, owner uuid, owner_id text, metadata jsonb, created_at timestamptz default now(),
  updated_at timestamptz default now(), unique (bucket_id, name));
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable
  as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
grant usage on schema storage to authenticated, anon;
grant all on storage.objects, storage.buckets to authenticated, anon;
grant execute on function storage.foldername(text) to authenticated, anon;
```

`tests/006_007_rls.sql` still passes on 001 to 010: it waives the e1 fee before check-in when `payments` exists, and
its function-grant check ignores the functions added by 008 to 010.

Regenerate types after a schema change (local database only):

```bash
npx supabase gen types typescript --db-url "postgresql://postgres:postgres@127.0.0.1:5433/<db>?sslmode=disable" \
  --schema public > src/types/database.ts
```

## Rollback (008 to 010)

Run `rollback/010_down.sql`, `rollback/009_down.sql`, `rollback/008_down.sql`, then 007/006 if needed. Empty both
buckets first (a bucket with objects cannot be deleted). `008_down` restores DB-01's `cancel_registration` and the
placeholder fee rule. Verified locally: 001-010 → down to 007 gives a schema identical to a fresh 001-007 →
up again → all tests pass. After go-live, restore from a backup instead.

## E-posta bildirimleri (011)

`011_notifications.sql` adds `notification_preferences` and `notification_outbox`, triggers on
`event_registrations`, `payments` and `events`, and four `service_role`-only functions:

| Function | Called by | Notes |
| --- | --- | --- |
| `enqueue_due_notifications()` | `/api/cron/notifications` | 24h / 2h event reminders and a one-time payment reminder; returns counts |
| `claim_notifications(p_limit)` | `/api/cron/notifications` | locks due rows (`skip locked`), re-validates each one, applies preferences, suppression, quiet hours (22:00–08:00 Europe/Istanbul) and a daily cap of 4 optional e-mails |
| `finish_notification(p_id, p_resend_id, p_error, p_retryable)` | `/api/cron/notifications` | `sent`, or back-off retry (5/10/20/40 min), `failed` after 5 attempts |
| `suppress_email_address(p_email, p_reason)` | `/api/webhooks/resend` | hard bounce or complaint: no more e-mail to that address |

Rules worth knowing: every row has a unique `dedupe_key`, so a trigger or cron firing twice never makes a second
e-mail. A student cancelling their own unpaid registration gets no e-mail. Receipt uploads send nothing (the
student just saw the result). Event time/place edits within 15 minutes are merged into one e-mail and dropped
if reverted. `archived` before the start and deleting a future event both count as a cancellation.
`notification_preferences.email_locale` (`tr` | `en`, default `tr`) picks the e-mail language; `claim_notifications`
returns it as `locale`. Rollback: `rollback/011_down.sql`. Tests: `tests/011_notifications.sql`.
