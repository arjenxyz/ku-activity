-- 008: payments, receipt claims, cash hand-offs, custody transfers (DB-02)
--
-- Moves the in-memory payment model (src/lib/payments/*) into Postgres.
-- Every state change runs in a security definer RPC that locks its target
-- rows (`for update`) and re-checks state after the lock. Authenticated users
-- have no direct insert/update/delete on any payment table.
--
-- Receipts are never auto-approved: only review_payment_claim (admin, with
-- disclaimer acknowledgement) or accept_cash_handoff (assigned staff) set a
-- payment to 'paid'.
--
-- Error convention: raise exception '<CODE>' using errcode = 'P0001'.
-- New codes: FEE_LOCKED, PAYMENT_LOCKED, CLAIM_OPEN, ALREADY_REVIEWED,
-- DISCLAIMER_REQUIRED, NOTE_REQUIRED, ALREADY_PAID, TOKEN_USED, TOKEN_EXPIRED,
-- SAME_PERSON, HAS_PAYMENTS (plus DB-01's codes).
--
-- Audit actions: payment.claim_submit, payment.claim_cancel,
-- payment.claim_review, payment.waive, payment.refund, cash.handoff_create,
-- cash.accept, custody.create, custody.complete, event.delete, staff.assign,
-- staff.unassign.
--
-- Rollback: supabase/rollback/008_down.sql

-- ---------------------------------------------------------------------------
-- Schema
-- ---------------------------------------------------------------------------
create type public.payment_status as enum ('pending','claimed','paid','partial','waived','rejected');

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  registration_id uuid not null unique references public.event_registrations(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete cascade,
  amount_due numeric(10,2) not null check (amount_due >= 0),
  amount_paid numeric(10,2) not null default 0 check (amount_paid >= 0),
  status public.payment_status not null default 'pending',
  method text check (method in ('transfer','cash')),
  payment_code text not null unique,
  note text not null default '',
  custodian_id uuid references public.profiles(id) on delete set null,
  refund_status text not null default 'none' check (refund_status in ('none','pending','refunded')),
  refund_note text not null default '',
  updated_at timestamptz not null default now()
);

create table public.payment_claims (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments(id) on delete cascade,
  receipt_path text not null,             -- object path in storage bucket 'receipts'
  receipt_file_name text not null,
  receipt_mime text not null,
  ocr jsonb not null default '{}'::jsonb, -- {code, amount, iban, dateText, rawText}
  code_matched boolean not null default false,
  amount_matched boolean not null default false,
  iban_matched boolean not null default false,
  confidence text not null check (confidence in ('strong','partial','weak')),
  extract_method text not null check (extract_method in ('pdf-text','ocr','empty')),
  status text not null default 'awaiting_review'
    check (status in ('awaiting_review','approved','rejected','cancelled')),
  submitted_by uuid not null references public.profiles(id),
  submitted_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  review_note text not null default '',
  disclaimer_ack boolean not null default false
);
create unique index payment_claims_one_open on public.payment_claims(payment_id) where status = 'awaiting_review';

create table public.cash_handoffs (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments(id) on delete cascade,
  token_hash text not null unique,
  amount numeric(10,2) not null check (amount > 0),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  consumed_by uuid references public.profiles(id)
);

create table public.custody_transfers (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  amount numeric(10,2) not null check (amount > 0),
  channel text not null check (channel in ('cash','bank_transfer')),
  from_profile_id uuid not null references public.profiles(id),
  to_profile_id uuid references public.profiles(id),
  token_hash text not null unique,
  status text not null default 'pending' check (status in ('pending','completed','cancelled')),
  note text not null default '',
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

-- Foreign-key indexes (registration_id, token_hash, payment_code are already unique)
create index payments_event_status_idx on public.payments (event_id, status);
create index payments_custodian_idx on public.payments (custodian_id);
create index payment_claims_payment_idx on public.payment_claims (payment_id);
create index payment_claims_submitted_by_idx on public.payment_claims (submitted_by);
create index payment_claims_reviewed_by_idx on public.payment_claims (reviewed_by);
create index cash_handoffs_payment_idx on public.cash_handoffs (payment_id);
create index cash_handoffs_created_by_idx on public.cash_handoffs (created_by);
create index cash_handoffs_consumed_by_idx on public.cash_handoffs (consumed_by);
create index custody_transfers_event_idx on public.custody_transfers (event_id);
create index custody_transfers_from_idx on public.custody_transfers (from_profile_id);
create index custody_transfers_to_idx on public.custody_transfers (to_profile_id);

create trigger payments_set_updated_at
  before update on public.payments
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS: select only; every write goes through the RPCs below
-- ---------------------------------------------------------------------------
alter table public.payments enable row level security;
alter table public.payment_claims enable row level security;
alter table public.cash_handoffs enable row level security;
alter table public.custody_transfers enable row level security;

revoke all on public.payments, public.payment_claims, public.cash_handoffs, public.custody_transfers from anon;
revoke insert, update, delete, truncate on public.payments, public.payment_claims,
  public.cash_handoffs, public.custody_transfers from authenticated;

create policy payments_select on public.payments
  for select to authenticated
  using (
    (select public.is_admin())
    or public.is_event_staff(event_id)
    or exists (select 1 from public.event_registrations r
               where r.id = registration_id and r.profile_id = (select auth.uid()))
  );

-- Staff do not see receipts.
create policy payment_claims_select on public.payment_claims
  for select to authenticated
  using (submitted_by = (select auth.uid()) or (select public.is_admin()));

create policy cash_handoffs_select on public.cash_handoffs
  for select to authenticated
  using (
    created_by = (select auth.uid())
    or (select public.is_admin())
    or exists (select 1 from public.payments p
               where p.id = payment_id and public.is_event_staff(p.event_id))
  );

create policy custody_transfers_select on public.custody_transfers
  for select to authenticated
  using (
    (select public.is_admin())
    or from_profile_id = (select auth.uid())
    or to_profile_id = (select auth.uid())
    or public.is_event_staff(event_id)
  );

-- ---------------------------------------------------------------------------
-- Payment row per registration on paid events
-- ---------------------------------------------------------------------------
create or replace function public._payment_code(p_prefix text)
returns text
language plpgsql
volatile
set search_path = public
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_try integer := 0;
begin
  loop
    v_try := v_try + 1;
    v_code := coalesce(nullif(btrim(p_prefix), ''), 'EMS') || '-' || (
      select string_agg(substr(v_alphabet, 1 + floor(random() * 32)::integer, 1), '')
        from generate_series(1, 4));
    exit when not exists (select 1 from public.payments where payment_code = v_code);
    if v_try >= 50 then
      raise exception 'INVALID_INPUT' using errcode = 'P0001', detail = 'payment code space exhausted';
    end if;
  end loop;
  return v_code;
end;
$$;

create or replace function public._registration_create_payment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.events%rowtype;
  v_try integer := 0;
begin
  select * into v_event from public.events where id = new.event_id;
  if v_event.fee_amount > 0 then
    loop
      v_try := v_try + 1;
      begin
        insert into public.payments (registration_id, event_id, amount_due, payment_code)
        values (new.id, new.event_id, v_event.fee_amount, public._payment_code(v_event.registration_prefix));
        exit;
      exception when unique_violation then
        -- a concurrent insert took the same code; retry with a new one
        if v_try >= 5 then
          raise;
        end if;
      end;
    end loop;
  end if;
  return new;
end;
$$;

create trigger event_registrations_create_payment
  after insert on public.event_registrations
  for each row execute function public._registration_create_payment();

-- ---------------------------------------------------------------------------
-- Fee rule (replaces DB-01's placeholder)
-- Paid or waived payment clears; no payment row clears only on a free event.
-- ---------------------------------------------------------------------------
create or replace function public.registration_fee_cleared(p_registration_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select case
             when p.id is not null then p.status in ('paid', 'waived')
             else e.fee_amount = 0
           end
      from public.event_registrations r
      join public.events e on e.id = r.event_id
      left join public.payments p on p.registration_id = r.id
     where r.id = p_registration_id
  ), false)
$$;

-- ---------------------------------------------------------------------------
-- Fee lock: the fee cannot change once an active registration exists
-- ---------------------------------------------------------------------------
create or replace function public._events_fee_lock()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.fee_amount is distinct from old.fee_amount
     and exists (select 1 from public.event_registrations
                 where event_id = old.id and status <> 'cancelled') then
    raise exception 'FEE_LOCKED' using errcode = 'P0001',
      hint = 'Kayıt alınmış bir etkinliğin ücreti değiştirilemez.';
  end if;
  return new;
end;
$$;

create trigger events_fee_lock
  before update of fee_amount on public.events
  for each row execute function public._events_fee_lock();

-- ---------------------------------------------------------------------------
-- Staff assignment audit (staff.assign / staff.unassign)
-- ---------------------------------------------------------------------------
create or replace function public._staff_assignment_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    perform public._audit('staff.assign', 'event', new.event_id,
      jsonb_build_object('profile_id', new.profile_id));
    return new;
  else
    perform public._audit('staff.unassign', 'event', old.event_id,
      jsonb_build_object('profile_id', old.profile_id));
    return old;
  end if;
end;
$$;

create trigger event_staff_assignments_audit
  after insert or delete on public.event_staff_assignments
  for each row execute function public._staff_assignment_audit();

-- ---------------------------------------------------------------------------
-- View: participants (security invoker: base-table RLS decides visibility)
-- ---------------------------------------------------------------------------
create view public.event_participants
with (security_invoker = true)
as
select
  r.event_id,
  r.id as registration_id,
  r.registration_no,
  r.registered_at,
  r.profile_id,
  pr.full_name,
  pr.student_no,
  pr.department,
  pr.class_year,
  pr.phone,
  pr.email,
  pay.id as payment_id,
  pay.payment_code,
  pay.status as payment_status,
  pay.amount_due,
  pay.amount_paid,
  pay.method as payment_method,
  pay.note as payment_note,
  pay.custodian_id,
  cu.full_name as custodian_name,
  coalesce(sc.scans_count, 0) as scans_count,
  sc.last_scan_at
from public.event_registrations r
left join public.profiles pr on pr.id = r.profile_id
left join public.payments pay on pay.registration_id = r.id
left join public.profiles cu on cu.id = pay.custodian_id
left join lateral (
  select count(*)::integer as scans_count, max(s.scanned_at) as last_scan_at
    from public.checkin_scans s
   where s.registration_id = r.id
) sc on true
where r.status <> 'cancelled';

revoke all on public.event_participants from anon;
revoke insert, update, delete, truncate on public.event_participants from authenticated;
grant select on public.event_participants to authenticated;

-- ---------------------------------------------------------------------------
-- Staff participant list: names without contact data, for assigned staff
-- ---------------------------------------------------------------------------
create or replace function public.event_participants_staff(p_event_id uuid)
returns table (
  registration_id uuid,
  registration_no text,
  full_name text,
  payment_status public.payment_status,
  amount_due numeric,
  amount_paid numeric,
  payment_method text,
  scans_count integer,
  last_scan_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;
  if not public.is_event_staff(p_event_id) then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;
  return query
    select r.id, r.registration_no, pr.full_name, pay.status, pay.amount_due, pay.amount_paid,
           pay.method,
           (select count(*)::integer from public.checkin_scans s where s.registration_id = r.id),
           (select max(s.scanned_at) from public.checkin_scans s where s.registration_id = r.id)
      from public.event_registrations r
      left join public.profiles pr on pr.id = r.profile_id
      left join public.payments pay on pay.registration_id = r.id
     where r.event_id = p_event_id and r.status <> 'cancelled'
     order by r.registration_no;
end;
$$;

-- ---------------------------------------------------------------------------
-- cancel_registration (replaces DB-01's version): payment-aware
-- ---------------------------------------------------------------------------
create or replace function public.cancel_registration(p_registration_id uuid)
returns public.event_registrations
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_reg public.event_registrations%rowtype;
  v_pay public.payments%rowtype;
  v_has_pay boolean;
  v_deadline timestamptz;
  v_admin boolean := public.is_admin();
  v_claims integer := 0;
  v_refund boolean := false;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;

  select * into v_reg from public.event_registrations where id = p_registration_id for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_reg.profile_id <> v_uid and not v_admin then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  -- Re-checked after the lock: a second click returns the cancelled row unchanged.
  if v_reg.status = 'cancelled' then
    return v_reg;
  end if;

  select * into v_pay from public.payments where registration_id = v_reg.id for update;
  v_has_pay := found;

  if not v_admin then
    select registration_deadline into v_deadline from public.events where id = v_reg.event_id;
    if v_deadline is not null and now() > v_deadline then
      raise exception 'DEADLINE_PASSED' using errcode = 'P0001';
    end if;
    -- Money is (or may be) involved: only an admin can cancel and start a refund.
    if v_has_pay and (v_pay.status in ('claimed', 'paid', 'partial') or v_pay.amount_paid > 0) then
      raise exception 'PAYMENT_LOCKED' using errcode = 'P0001',
        hint = 'Ödemesi alınmış veya incelemedeki bir kaydı iptal etmek için yöneticiyle iletişime geçin.';
    end if;
  end if;

  update public.event_registrations
     set status = 'cancelled', cancelled_at = now()
   where id = p_registration_id
  returning * into v_reg;

  if v_has_pay then
    update public.payment_claims
       set status = 'cancelled'
     where payment_id = v_pay.id and status = 'awaiting_review';
    get diagnostics v_claims = row_count;

    v_refund := v_pay.amount_paid > 0 and v_pay.refund_status = 'none';
    update public.payments
       set status = case when status = 'claimed' then 'pending'::public.payment_status else status end,
           refund_status = case when v_refund then 'pending' else refund_status end
     where id = v_pay.id;
  end if;

  perform public._audit('registration.cancel', 'registration', v_reg.id,
    jsonb_build_object('event_id', v_reg.event_id, 'by_admin', v_reg.profile_id <> v_uid,
                       'claims_cancelled', v_claims, 'refund_pending', v_refund));

  return v_reg;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: mark_payment_refunded (admin)
-- ---------------------------------------------------------------------------
create or replace function public.mark_payment_refunded(p_payment_id uuid, p_note text)
returns public.payments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_pay public.payments%rowtype;
  v_note text := btrim(coalesce(p_note, ''));
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;
  if not public.is_admin() then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;
  if v_note = '' then
    raise exception 'NOTE_REQUIRED' using errcode = 'P0001';
  end if;

  select * into v_pay from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_pay.refund_status = 'refunded' then
    return v_pay;                                   -- repeat call
  end if;
  if v_pay.refund_status <> 'pending' then
    raise exception 'INVALID_INPUT' using errcode = 'P0001', detail = 'no refund pending';
  end if;

  update public.payments
     set refund_status = 'refunded', refund_note = v_note
   where id = p_payment_id
  returning * into v_pay;

  perform public._audit('payment.refund', 'payment', v_pay.id,
    jsonb_build_object('event_id', v_pay.event_id, 'registration_id', v_pay.registration_id,
                       'amount', v_pay.amount_paid));
  return v_pay;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: submit_payment_claim (registration owner)
-- ---------------------------------------------------------------------------
create or replace function public.submit_payment_claim(
  p_registration_id uuid,
  p_receipt_path text,
  p_file_name text,
  p_mime text,
  p_ocr jsonb,
  p_code_matched boolean,
  p_amount_matched boolean,
  p_iban_matched boolean,
  p_confidence text,
  p_extract_method text
)
returns public.payment_claims
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_reg public.event_registrations%rowtype;
  v_pay public.payments%rowtype;
  v_claim public.payment_claims%rowtype;
  v_prefix text;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;

  select * into v_reg from public.event_registrations where id = p_registration_id;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_reg.profile_id <> v_uid then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  v_prefix := v_uid::text || '/' || v_reg.id::text || '/';
  if p_receipt_path is null
     or left(p_receipt_path, length(v_prefix)) <> v_prefix
     or length(p_receipt_path) <= length(v_prefix)
     or position('..' in p_receipt_path) > 0
     or nullif(btrim(p_file_name), '') is null
     or p_mime is null or p_mime not in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')
     or p_confidence is null or p_confidence not in ('strong', 'partial', 'weak')
     or p_extract_method is null or p_extract_method not in ('pdf-text', 'ocr', 'empty')
     or (p_ocr is not null and jsonb_typeof(p_ocr) <> 'object') then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;

  select * into v_pay from public.payments where registration_id = v_reg.id for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  -- re-read the registration after the payment lock (cancel takes both locks)
  select * into v_reg from public.event_registrations where id = p_registration_id;
  if v_reg.status = 'cancelled' then
    raise exception 'REGISTRATION_CANCELLED' using errcode = 'P0001';
  end if;
  if v_pay.status = 'claimed'
     or exists (select 1 from public.payment_claims
                where payment_id = v_pay.id and status = 'awaiting_review') then
    raise exception 'CLAIM_OPEN' using errcode = 'P0001';
  end if;
  if v_pay.status not in ('pending', 'rejected') then
    raise exception 'ALREADY_PAID' using errcode = 'P0001';
  end if;

  insert into public.payment_claims (
    payment_id, receipt_path, receipt_file_name, receipt_mime, ocr,
    code_matched, amount_matched, iban_matched, confidence, extract_method, submitted_by
  ) values (
    v_pay.id, p_receipt_path, btrim(p_file_name), p_mime, coalesce(p_ocr, '{}'::jsonb),
    coalesce(p_code_matched, false), coalesce(p_amount_matched, false), coalesce(p_iban_matched, false),
    p_confidence, p_extract_method, v_uid
  )
  returning * into v_claim;

  -- Never 'paid' here: a human reviews every receipt.
  update public.payments set status = 'claimed', method = 'transfer' where id = v_pay.id;

  perform public._audit('payment.claim_submit', 'payment_claim', v_claim.id,
    jsonb_build_object('payment_id', v_pay.id, 'event_id', v_pay.event_id, 'confidence', p_confidence));
  return v_claim;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: cancel_payment_claim (submitter)
-- ---------------------------------------------------------------------------
create or replace function public.cancel_payment_claim(p_claim_id uuid)
returns public.payment_claims
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_claim public.payment_claims%rowtype;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;

  select * into v_claim from public.payment_claims where id = p_claim_id;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_claim.submitted_by <> v_uid then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  -- lock order everywhere: payment, then claim
  perform 1 from public.payments where id = v_claim.payment_id for update;
  select * into v_claim from public.payment_claims where id = p_claim_id for update;
  if v_claim.status = 'cancelled' then
    return v_claim;                                 -- repeat call
  end if;
  if v_claim.status <> 'awaiting_review' then
    raise exception 'ALREADY_REVIEWED' using errcode = 'P0001';
  end if;

  update public.payment_claims set status = 'cancelled' where id = p_claim_id
  returning * into v_claim;
  update public.payments set status = 'pending'
   where id = v_claim.payment_id and status = 'claimed';

  perform public._audit('payment.claim_cancel', 'payment_claim', v_claim.id,
    jsonb_build_object('payment_id', v_claim.payment_id));
  return v_claim;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: review_payment_claim (admin)
-- ---------------------------------------------------------------------------
create or replace function public.review_payment_claim(
  p_claim_id uuid,
  p_approve boolean,
  p_note text,
  p_disclaimer_ack boolean
)
returns public.payment_claims
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_claim public.payment_claims%rowtype;
  v_pay public.payments%rowtype;
  v_note text := btrim(coalesce(p_note, ''));
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;
  if not public.is_admin() then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;
  if p_approve is null then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;
  if p_approve and p_disclaimer_ack is distinct from true then
    raise exception 'DISCLAIMER_REQUIRED' using errcode = 'P0001';
  end if;
  if not p_approve and v_note = '' then
    raise exception 'NOTE_REQUIRED' using errcode = 'P0001';
  end if;

  select * into v_claim from public.payment_claims where id = p_claim_id;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  select * into v_pay from public.payments where id = v_claim.payment_id for update;
  select * into v_claim from public.payment_claims where id = p_claim_id for update;
  if v_claim.status <> 'awaiting_review' then
    raise exception 'ALREADY_REVIEWED' using errcode = 'P0001';
  end if;

  update public.payment_claims
     set status = case when p_approve then 'approved' else 'rejected' end,
         reviewed_by = v_uid,
         reviewed_at = now(),
         review_note = v_note,
         disclaimer_ack = coalesce(p_disclaimer_ack, false)
   where id = p_claim_id
  returning * into v_claim;

  if p_approve then
    update public.payments
       set status = 'paid', amount_paid = amount_due, method = 'transfer', custodian_id = v_uid
     where id = v_pay.id;
  else
    update public.payments
       set status = 'rejected', note = v_note
     where id = v_pay.id;
  end if;

  perform public._audit('payment.claim_review', 'payment_claim', v_claim.id,
    jsonb_build_object('payment_id', v_pay.id, 'event_id', v_pay.event_id,
                       'approved', p_approve, 'amount', v_pay.amount_due));
  return v_claim;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: create_cash_handoff (registration owner); QR valid 15 minutes
-- ---------------------------------------------------------------------------
create or replace function public.create_cash_handoff(p_registration_id uuid, p_token_hash text)
returns public.cash_handoffs
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_reg public.event_registrations%rowtype;
  v_pay public.payments%rowtype;
  v_row public.cash_handoffs%rowtype;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;
  if nullif(btrim(p_token_hash), '') is null then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;

  select * into v_reg from public.event_registrations where id = p_registration_id;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_reg.profile_id <> v_uid then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  select * into v_pay from public.payments where registration_id = v_reg.id for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  select * into v_reg from public.event_registrations where id = p_registration_id;
  if v_reg.status = 'cancelled' then
    raise exception 'REGISTRATION_CANCELLED' using errcode = 'P0001';
  end if;
  if v_pay.status in ('paid', 'waived') or v_pay.amount_due - v_pay.amount_paid <= 0 then
    raise exception 'ALREADY_PAID' using errcode = 'P0001';
  end if;
  if v_pay.status = 'claimed' then
    raise exception 'CLAIM_OPEN' using errcode = 'P0001';
  end if;

  insert into public.cash_handoffs (payment_id, token_hash, amount, created_by, expires_at)
  values (v_pay.id, btrim(p_token_hash), v_pay.amount_due - v_pay.amount_paid, v_uid,
          now() + interval '15 minutes')
  returning * into v_row;

  perform public._audit('cash.handoff_create', 'payment', v_pay.id,
    jsonb_build_object('event_id', v_pay.event_id, 'handoff_id', v_row.id, 'amount', v_row.amount));
  return v_row;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: accept_cash_handoff (assigned staff or admin); single use
-- ---------------------------------------------------------------------------
create or replace function public.accept_cash_handoff(p_token_hash text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.cash_handoffs%rowtype;
  v_pay public.payments%rowtype;
  v_reg_status text;
  v_result jsonb;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;
  if nullif(btrim(p_token_hash), '') is null then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;

  select * into v_row from public.cash_handoffs where token_hash = btrim(p_token_hash);
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  select * into v_pay from public.payments where id = v_row.payment_id;
  if not public.is_event_staff(v_pay.event_id) then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  -- lock payment, then hand-off; re-check after the lock
  select * into v_pay from public.payments where id = v_row.payment_id for update;
  select * into v_row from public.cash_handoffs where id = v_row.id for update;
  if v_row.consumed_at is not null then
    raise exception 'TOKEN_USED' using errcode = 'P0001';
  end if;
  if v_row.expires_at <= now() then
    raise exception 'TOKEN_EXPIRED' using errcode = 'P0001';
  end if;
  select status into v_reg_status from public.event_registrations where id = v_pay.registration_id;
  if v_reg_status = 'cancelled' then
    raise exception 'REGISTRATION_CANCELLED' using errcode = 'P0001';
  end if;
  if v_pay.status in ('paid', 'waived') then
    raise exception 'ALREADY_PAID' using errcode = 'P0001';
  end if;

  update public.cash_handoffs set consumed_at = now(), consumed_by = v_uid where id = v_row.id;

  -- a pending transfer claim is superseded by the cash payment
  update public.payment_claims set status = 'cancelled'
   where payment_id = v_pay.id and status = 'awaiting_review';

  update public.payments
     set status = 'paid',
         amount_paid = least(amount_due, amount_paid + v_row.amount),
         method = 'cash',
         custodian_id = v_uid
   where id = v_pay.id;

  perform public._audit('cash.accept', 'payment', v_pay.id,
    jsonb_build_object('event_id', v_pay.event_id, 'handoff_id', v_row.id, 'amount', v_row.amount));

  select to_jsonb(p) into v_result from public.event_participants p
   where p.registration_id = v_pay.registration_id;
  return v_result;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: create_custody_transfer (event staff or admin)
-- ---------------------------------------------------------------------------
create or replace function public.create_custody_transfer(
  p_event_id uuid,
  p_amount numeric,
  p_channel text,
  p_note text,
  p_token_hash text
)
returns public.custody_transfers
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.custody_transfers%rowtype;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;
  if not public.is_event_staff(p_event_id) then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.events where id = p_event_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount >= 100000000
     or p_channel is null or p_channel not in ('cash', 'bank_transfer')
     or nullif(btrim(p_token_hash), '') is null then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;

  insert into public.custody_transfers (event_id, amount, channel, from_profile_id, token_hash, note)
  values (p_event_id, round(p_amount, 2), p_channel, v_uid, btrim(p_token_hash),
          btrim(coalesce(p_note, '')))
  returning * into v_row;

  perform public._audit('custody.create', 'custody_transfer', v_row.id,
    jsonb_build_object('event_id', p_event_id, 'amount', v_row.amount, 'channel', p_channel));
  return v_row;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: complete_custody_transfer (receiving event staff or admin)
-- ---------------------------------------------------------------------------
create or replace function public.complete_custody_transfer(p_token_hash text)
returns public.custody_transfers
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.custody_transfers%rowtype;
  v_moved integer;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;
  if nullif(btrim(p_token_hash), '') is null then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;

  select * into v_row from public.custody_transfers where token_hash = btrim(p_token_hash);
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if not public.is_event_staff(v_row.event_id) then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  select * into v_row from public.custody_transfers where id = v_row.id for update;
  if v_row.status <> 'pending' then
    raise exception 'TOKEN_USED' using errcode = 'P0001';
  end if;
  if v_row.from_profile_id = v_uid then
    raise exception 'SAME_PERSON' using errcode = 'P0001';
  end if;

  update public.custody_transfers
     set to_profile_id = v_uid, status = 'completed', completed_at = now()
   where id = v_row.id
  returning * into v_row;

  -- the sender's collected money for this event now sits with the receiver
  update public.payments
     set custodian_id = v_uid
   where event_id = v_row.event_id
     and custodian_id = v_row.from_profile_id
     and status in ('paid', 'partial')
     and refund_status <> 'refunded';
  get diagnostics v_moved = row_count;

  perform public._audit('custody.complete', 'custody_transfer', v_row.id,
    jsonb_build_object('event_id', v_row.event_id, 'amount', v_row.amount,
                       'from_profile_id', v_row.from_profile_id, 'payments_moved', v_moved));
  return v_row;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: waive_payment (admin)
-- ---------------------------------------------------------------------------
create or replace function public.waive_payment(p_payment_id uuid, p_note text)
returns public.payments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_pay public.payments%rowtype;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;
  if not public.is_admin() then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  select * into v_pay from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_pay.status = 'waived' then
    return v_pay;                                   -- repeat call
  end if;
  if v_pay.status = 'paid' then
    raise exception 'ALREADY_PAID' using errcode = 'P0001';
  end if;

  update public.payment_claims set status = 'cancelled'
   where payment_id = v_pay.id and status = 'awaiting_review';

  update public.payments
     set status = 'waived', note = btrim(coalesce(p_note, ''))
   where id = p_payment_id
  returning * into v_pay;

  perform public._audit('payment.waive', 'payment', v_pay.id,
    jsonb_build_object('event_id', v_pay.event_id, 'registration_id', v_pay.registration_id,
                       'amount_due', v_pay.amount_due));
  return v_pay;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: event_custody_holdings (admin or event staff); refunded money excluded
-- ---------------------------------------------------------------------------
create or replace function public.event_custody_holdings(p_event_id uuid)
returns table (profile_id uuid, full_name text, amount numeric, payment_count integer)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;
  if not public.is_event_staff(p_event_id) then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;
  return query
    select p.custodian_id, pr.full_name, sum(p.amount_paid)::numeric, count(*)::integer
      from public.payments p
      left join public.profiles pr on pr.id = p.custodian_id
     where p.event_id = p_event_id
       and p.custodian_id is not null
       and p.status in ('paid', 'partial')
       and p.amount_paid > 0
       and p.refund_status <> 'refunded'
     group by p.custodian_id, pr.full_name
     order by 3 desc;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: admin_delete_event (admin); refused once money was collected
-- ---------------------------------------------------------------------------
create or replace function public.admin_delete_event(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_event public.events%rowtype;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = 'P0001';
  end if;
  if not public.is_admin() then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  select * into v_event from public.events where id = p_event_id for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.payments where event_id = p_event_id and amount_paid > 0) then
    raise exception 'HAS_PAYMENTS' using errcode = 'P0001',
      hint = 'Ödeme alınmış etkinlik silinemez; durumunu "Tamamlandı" yapın.';
  end if;

  delete from public.events where id = p_event_id;

  perform public._audit('event.delete', 'event', p_event_id,
    jsonb_build_object('slug', v_event.slug, 'title', v_event.title));
end;
$$;

-- ---------------------------------------------------------------------------
-- Function privileges: revoke the defaults on every new function, grant
-- explicitly. Internal helpers and trigger functions get no grants.
-- (create or replace keeps the existing grants of cancel_registration and
-- registration_fee_cleared from 007.)
-- ---------------------------------------------------------------------------
revoke execute on function
  public._payment_code(text),
  public._registration_create_payment(),
  public._events_fee_lock(),
  public._staff_assignment_audit(),
  public.event_participants_staff(uuid),
  public.mark_payment_refunded(uuid, text),
  public.submit_payment_claim(uuid, text, text, text, jsonb, boolean, boolean, boolean, text, text),
  public.cancel_payment_claim(uuid),
  public.review_payment_claim(uuid, boolean, text, boolean),
  public.create_cash_handoff(uuid, text),
  public.accept_cash_handoff(text),
  public.create_custody_transfer(uuid, numeric, text, text, text),
  public.complete_custody_transfer(text),
  public.waive_payment(uuid, text),
  public.event_custody_holdings(uuid),
  public.admin_delete_event(uuid)
from public, anon, authenticated;

grant execute on function
  public.event_participants_staff(uuid),
  public.mark_payment_refunded(uuid, text),
  public.submit_payment_claim(uuid, text, text, text, jsonb, boolean, boolean, boolean, text, text),
  public.cancel_payment_claim(uuid),
  public.review_payment_claim(uuid, boolean, text, boolean),
  public.create_cash_handoff(uuid, text),
  public.accept_cash_handoff(text),
  public.create_custody_transfer(uuid, numeric, text, text, text),
  public.complete_custody_transfer(text),
  public.waive_payment(uuid, text),
  public.event_custody_holdings(uuid),
  public.admin_delete_event(uuid)
to authenticated;
