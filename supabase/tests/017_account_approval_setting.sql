-- Tests for migration 017 (hesap onayı ayarı, tek onay sistemi).
--
-- Run against a LOCAL database with all migrations applied (scripts/db-test.sh does this).
-- Everything runs in one transaction and is rolled back.

\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = notice;
\o /dev/null

begin;

create schema tests;

create function tests.ok(p_cond boolean, p_desc text) returns void
language plpgsql as $$
begin
  if p_cond is distinct from true then
    raise exception 'FAILED: %', p_desc;
  end if;
  raise notice 'ok - %', p_desc;
end $$;

create function tests.throws(p_sql text, p_expected text, p_desc text) returns void
language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm = p_expected or sqlstate = p_expected then
      raise notice 'ok - % (%)', p_desc, p_expected;
      return;
    end if;
    raise exception 'FAILED: % — expected %, got % / %', p_desc, p_expected, sqlstate, sqlerrm;
  end;
  raise exception 'FAILED: % — expected %, but it succeeded', p_desc, p_expected;
end $$;

-- scripts/db-test.sh turns approval off for older tests; turn it on here.
update public.app_settings set value = 'true' where key = 'account_approval_required';
select tests.ok(public.account_approval_required(), 'setting on: account approval required');

insert into auth.users (id, email, raw_user_meta_data) values
  ('17000000-0000-0000-0000-000000000001', 'pending@example.test',
   '{"full_name":"Bekleyen","role":"admin","is_active":true}');

select tests.ok(
  (select role = 'student' and approval_status = 'pending' and registration_status = 'pending' and not is_active
     from public.profiles where id = '17000000-0000-0000-0000-000000000001'),
  'approval on: new signup is a pending, inactive student (metadata role ignored)');

select tests.throws(
  $$update public.profiles set is_active = true where id = '17000000-0000-0000-0000-000000000001'$$,
  '23514', 'pending profile cannot be active');

-- Onaylamak registration_status'u da açar (eski çakışma).
update public.profiles set approval_status = 'approved', is_active = true
 where id = '17000000-0000-0000-0000-000000000001';
select tests.ok(
  (select registration_status = 'approved' and is_active
     from public.profiles where id = '17000000-0000-0000-0000-000000000001'),
  'approving syncs registration_status');

-- Ayar kapalı: yeni kayıt hemen aktif.
update public.app_settings set value = 'false' where key = 'account_approval_required';
select tests.ok(not public.account_approval_required(), 'setting off');

insert into auth.users (id, email, raw_user_meta_data) values
  ('17000000-0000-0000-0000-000000000002', 'auto@example.test', '{"full_name":"Otomatik"}');
select tests.ok(
  (select role = 'student' and approval_status = 'approved' and registration_status = 'approved' and is_active
     from public.profiles where id = '17000000-0000-0000-0000-000000000002'),
  'approval off: new signup is an active student');

-- Bozuk değer güvenli tarafa düşer (onay gerekli).
update public.app_settings set value = '"hayir"' where key = 'account_approval_required';
select tests.ok(public.account_approval_required(), 'non-boolean setting falls back to approval required');

-- Yeniden çalıştırma: ayar kapalıyken bekleyen öğrenciler açılır, görevli/admin'e dokunulmaz.
update public.app_settings set value = 'true' where key = 'account_approval_required';
insert into auth.users (id, email) values
  ('17000000-0000-0000-0000-000000000003', 'student-wait@example.test'),
  ('17000000-0000-0000-0000-000000000004', 'staff-wait@example.test');
update public.profiles set role = 'staff' where id = '17000000-0000-0000-0000-000000000004';
update public.app_settings set value = 'false' where key = 'account_approval_required';

\o
\ir ../migrations/017_account_approval_setting.sql
\o /dev/null

select tests.ok(
  (select approval_status = 'approved' and is_active
     from public.profiles where id = '17000000-0000-0000-0000-000000000003'),
  're-run with approval off activates pending students');
select tests.ok(
  (select approval_status = 'pending' and not is_active
     from public.profiles where id = '17000000-0000-0000-0000-000000000004'),
  're-run leaves pending staff untouched');
select tests.ok(
  (select value = 'false'::jsonb from public.app_settings where key = 'account_approval_required'),
  're-run keeps the chosen setting');
select tests.ok(
  not exists (select 1 from information_schema.columns
               where table_schema = 'public' and table_name = 'profiles' and column_name = 'approval_code'),
  'old approval_code column is gone');
select tests.ok(
  not exists (select 1 from pg_proc where proname = 'approve_pending_registration'),
  'old approve_pending_registration is gone');

\o
\echo 'ok - 017 account approval setting'
rollback;
