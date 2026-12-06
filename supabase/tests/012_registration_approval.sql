-- Tests for migration 012 (two-stage registration and approval guards).
-- Run against the local database created by scripts/db-test.sh. Everything
-- runs in one transaction and is rolled back.

\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = notice;
\o /dev/null

begin;

create schema tests;
grant usage on schema tests to authenticated, service_role;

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

create function tests.as_user(p_user text) returns void
language sql as $$
  select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000' || p_user, true)
$$;

grant execute on all functions in schema tests to authenticated, service_role;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000a101', 'admin@test.local', '{"full_name":"Admin"}'),
  ('00000000-0000-0000-0000-00000000a102', 'pending@test.local',
   '{"full_name":"Pending User","role":"admin","registration_status":"approved","is_active":true}'),
  ('00000000-0000-0000-0000-00000000a103', 'student@test.local', '{"full_name":"Student User"}');

update public.profiles
   set role = 'admin', registration_status = 'approved', is_active = true, approval_code = null
 where id = '00000000-0000-0000-0000-00000000a101';

select tests.ok(
  (select role = 'student' and registration_status = 'pending' and not is_active
          and approval_code ~ '^KU-[A-F0-9]{24}$'
     from public.profiles where id = '00000000-0000-0000-0000-00000000a102'),
  'public signup ignores privileged metadata and receives a random pending approval code');
select tests.ok(
  not has_function_privilege(
    'authenticated',
    'public.approve_pending_registration(text,uuid,public.app_role)',
    'EXECUTE'
  ),
  'authenticated clients cannot call the approval RPC directly');
select tests.ok(
  not has_function_privilege(
    'authenticated',
    'public.cancel_registration_pending_guard(uuid)',
    'EXECUTE'
  )
  and not has_function_privilege(
    'authenticated',
    'public.submit_payment_claim_pending_guard(uuid,text,text,text,jsonb,boolean,boolean,boolean,text,text)',
    'EXECUTE'
  )
  and not has_function_privilege(
    'authenticated',
    'public.cancel_payment_claim_pending_guard(uuid)',
    'EXECUTE'
  ),
  'unguarded registration and payment RPC implementations are private');

set local role authenticated;
select tests.as_user('a102');
select tests.ok(
  (select count(*) = 1 from public.profiles
    where id = '00000000-0000-0000-0000-00000000a102'),
  'pending users can read their own profile for the approval screen');
select tests.ok(not public.is_active_profile(), 'pending profiles are not active');
select tests.throws(
  $q$select public.cancel_registration('00000000-0000-0000-0000-000000000001')$q$,
  'FORBIDDEN',
  'pending users cannot cancel registrations through the RPC'
);
select tests.throws(
  $q$select public.submit_payment_claim(
    '00000000-0000-0000-0000-000000000001', null, null, null, null,
    null, null, null, null, null
  )$q$,
  'FORBIDDEN',
  'pending users cannot submit payment claims through the RPC'
);
select tests.throws(
  $q$select public.cancel_payment_claim('00000000-0000-0000-0000-000000000001')$q$,
  'FORBIDDEN',
  'pending users cannot cancel payment claims through the RPC'
);
select tests.throws(
  $q$select public.approve_pending_registration(
    'KU-000000000000000000000000', '00000000-0000-0000-0000-00000000a101', 'student'
  )$q$,
  '42501',
  'pending users cannot approve registrations directly'
);
reset role;

select tests.throws(
  $q$update public.profiles set is_active = true
      where id = '00000000-0000-0000-0000-00000000a102'$q$,
  '23514',
  'database invariant prevents an active pending profile'
);

set local role service_role;
select public.approve_pending_registration(
  (select approval_code from public.profiles where id = '00000000-0000-0000-0000-00000000a102'),
  '00000000-0000-0000-0000-00000000a101',
  'staff'
);
select public.approve_pending_registration(
  (select approval_code from public.profiles where id = '00000000-0000-0000-0000-00000000a103'),
  '00000000-0000-0000-0000-00000000a101',
  'student'
);
reset role;

select tests.ok(
  (select registration_status = 'approved' and is_active and approval_code is null
          and role = 'staff' and approved_at is not null
          and approved_by = '00000000-0000-0000-0000-00000000a101'
     from public.profiles where id = '00000000-0000-0000-0000-00000000a102'),
  'admin can approve an account as event staff and consumes its one-time code');
select tests.ok(
  (select role = 'student' and registration_status = 'approved' and is_active
     from public.profiles where id = '00000000-0000-0000-0000-00000000a103'),
  'admin can approve an account as a student');
select tests.throws(
  $q$select public.approve_pending_registration(
    'KU-000000000000000000000000', '00000000-0000-0000-0000-00000000a101', 'student'
  )$q$,
  'INVALID_APPROVAL_CODE',
  'approval code cannot be reused'
);

rollback;
\o
\echo ALL TESTS PASSED
