-- Post-migration / post-restore validation for Buluşuruz (OPS-01).
--
-- Read-only. Safe on production, staging, a restored scratch database, and
-- in the Supabase SQL Editor (plain SQL, no psql meta-commands).
--
-- Every statement returns the same three columns: section, item, detail.
--   1. section = 'count'   : row count per table (always present, a summary)
--   2. section = 'problem' : one row per problem; ZERO rows when healthy
--
-- The problem query is last, so the SQL Editor (which shows only the last
-- result) shows the problems. With psql both result sets are printed:
--
--   psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f scripts/db/validate.sql
--
-- Details carry only ids, counts and table names: no names, e-mails or other
-- personal data, so the output may appear in CI logs.
--
-- It names only tables from migrations 001-010; tables added later are
-- covered by the generic RLS, row-count and foreign-key checks, so the file
-- works on any database from migration 010 onwards.

begin transaction read only;

-- ---------------------------------------------------------------------------
-- 1. Summary: exact row count of every table in public, plus auth.users and
--    storage.objects per bucket.
-- ---------------------------------------------------------------------------
select section, item, detail
  from (
    select 'count'::text as section,
           format('%I.%I', n.nspname, c.relname) as item,
           (xpath('/row/c/text()',
                  query_to_xml(format('select count(*) as c from %I.%I', n.nspname, c.relname),
                               false, true, '')))[1]::text as detail,
           0 as sort_group
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'p')
    union all
    select 'count', 'auth.users',
           (xpath('/row/c/text()', query_to_xml('select count(*) as c from auth.users', false, true, '')))[1]::text,
           1
     where to_regclass('auth.users') is not null
    union all
    select 'count', format('storage.objects[%s]', b.id),
           (xpath('/row/c/text()',
                  query_to_xml(format('select count(*) as c from storage.objects where bucket_id = %L', b.id),
                               false, true, '')))[1]::text,
           2
      from storage.buckets b
     where to_regclass('storage.buckets') is not null
       and b.id in ('receipts', 'public-assets')
  ) s
 order by sort_group, item;

-- ---------------------------------------------------------------------------
-- 2. Problems. Zero rows means healthy.
-- ---------------------------------------------------------------------------
with
-- Every foreign key in public, rendered as an anti-join that counts child
-- rows whose parent is missing. A normal database cannot have these; a
-- restore with session_replication_role = replica (triggers and FK checks
-- off) or a manual edit can.
fk as (
  select con.conname,
         format('%I.%I', cn.nspname, cl.relname) as child,
         format('%I.%I', pn.nspname, pl.relname) as parent,
         format(
           'select count(*) as c from %I.%I ch where %s and not exists (select 1 from %I.%I pa where %s)',
           cn.nspname, cl.relname,
           (select string_agg(format('ch.%I is not null', a.attname), ' and ')
              from unnest(con.conkey) with ordinality k(attnum, ord)
              join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k.attnum),
           pn.nspname, pl.relname,
           (select string_agg(format('pa.%I = ch.%I', pa.attname, ca.attname), ' and ')
              from unnest(con.conkey, con.confkey) with ordinality k(c_att, p_att, ord)
              join pg_attribute ca on ca.attrelid = con.conrelid and ca.attnum = k.c_att
              join pg_attribute pa on pa.attrelid = con.confrelid and pa.attnum = k.p_att)
         ) as sql
    from pg_constraint con
    join pg_class cl on cl.oid = con.conrelid
    join pg_namespace cn on cn.oid = cl.relnamespace
    join pg_class pl on pl.oid = con.confrelid
    join pg_namespace pn on pn.oid = pl.relnamespace
   where con.contype = 'f' and cn.nspname = 'public'
),
fk_orphans as (
  select conname, child, parent,
         (xpath('/row/c/text()', query_to_xml(sql, false, true, '')))[1]::text::bigint as orphans
    from fk
),
problems as (
  -- RLS must be on for every table in public (anon/authenticated reach them).
  select 'rls_disabled'::text as item,
         format('%I.%I', n.nspname, c.relname) as detail
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity

  -- A live registration for a paid event must have a payment row
  -- (trigger event_registrations_create_payment).
  union all
  select 'fee_registration_without_payment',
         format('registration %s, event %s', r.id, r.event_id)
    from public.event_registrations r
    join public.events e on e.id = r.event_id
   where e.fee_amount > 0
     and r.status <> 'cancelled'
     and not exists (select 1 from public.payments p where p.registration_id = r.id)

  -- Payment row must belong to the same event as its registration.
  union all
  select 'payment_event_mismatch',
         format('payment %s: event %s, registration event %s', p.id, p.event_id, r.event_id)
    from public.payments p
    join public.event_registrations r on r.id = p.registration_id
   where p.event_id <> r.event_id

  union all
  select 'amount_paid_exceeds_due',
         format('payment %s: paid %s > due %s', p.id, p.amount_paid, p.amount_due)
    from public.payments p
   where p.amount_paid > p.amount_due

  -- Money that was received must have someone holding it.
  union all
  select 'paid_without_custodian',
         format('payment %s (%s, %s)', p.id, p.status, coalesce(p.method, 'no method'))
    from public.payments p
   where p.status in ('paid', 'partial') and p.amount_paid > 0 and p.custodian_id is null

  -- At most one claim awaiting review per payment (index payment_claims_one_open).
  union all
  select 'multiple_open_claims',
         format('payment %s: %s open claims', pc.payment_id, count(*))
    from public.payment_claims pc
   where pc.status = 'awaiting_review'
   group by pc.payment_id
  having count(*) > 1

  union all
  select 'registrations_over_capacity',
         format('event %s: %s live registrations, capacity %s', e.id, count(r.id), e.capacity)
    from public.events e
    join public.event_registrations r on r.event_id = e.id and r.status <> 'cancelled'
   where e.capacity is not null
   group by e.id, e.capacity
  having count(r.id) > e.capacity

  -- Every receipt a claim points to must exist in Storage (bucket 'receipts').
  -- Storage files are not part of a database backup: after a restore this
  -- finds receipts that were not copied back.
  union all
  select 'claim_receipt_missing_in_storage',
         format('claim %s (%s)', pc.id, pc.status)
    from public.payment_claims pc
   where not exists (
       select 1 from storage.objects o
        where o.bucket_id = 'receipts' and o.name = pc.receipt_path
     )

  -- Broken foreign keys, generic over every FK in public (covers future
  -- tables too, and profiles -> auth.users).
  union all
  select 'orphan_rows',
         format('%s: %s rows point to missing %s (%s)', child, orphans, parent, conname)
    from fk_orphans
   where orphans > 0
)
select 'problem'::text as section, item, detail
  from problems
 order by item, detail;

commit;
