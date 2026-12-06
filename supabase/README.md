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

Do not apply anything to the hosted project until the pull request is reviewed and approved.

## Promote an admin

Every signup is a `student`; the `role` key in signup metadata is ignored (006).
Promote the **first** admin from the SQL editor (runs as the database owner):

```sql
update public.profiles
set role = 'admin'
where email = 'your-admin@example.com';
```

After that, admins change roles from the app through `admin_set_user_role(p_user_id, p_role, p_is_active)`.
An admin cannot demote or deactivate themselves.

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
