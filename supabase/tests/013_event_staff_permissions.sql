-- Tests for migration 013 event-staff roles and ownership boundaries.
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
  ('00000000-0000-0000-0000-00000000b101', 'owner@test.local', '{"full_name":"Event Owner"}'),
  ('00000000-0000-0000-0000-00000000b102', 'assigned@test.local', '{"full_name":"Assigned Staff"}'),
  ('00000000-0000-0000-0000-00000000b103', 'other@test.local', '{"full_name":"Other Staff"}');

update public.profiles
   set role = 'staff', registration_status = 'approved', is_active = true, approval_code = null
 where id in (
   '00000000-0000-0000-0000-00000000b101',
   '00000000-0000-0000-0000-00000000b102',
   '00000000-0000-0000-0000-00000000b103'
 );

set local role authenticated;
select tests.as_user('b101');

select public.staff_save_event(null, jsonb_build_object(
  'slug', 'staff-owned-event',
  'title', 'Staff owned event',
  'description', 'Created by its event lead',
  'location', 'Campus',
  'starts_at', now() + interval '10 days',
  'ends_at', now() + interval '11 days',
  'capacity', 10,
  'status', 'registration_open',
  'registration_prefix', 'STAFF',
  'fee_amount', 0,
  'planning', '{}'::jsonb,
  'days', jsonb_build_array(jsonb_build_object('day_date', (current_date + 10)::text)),
  'activities', '[]'::jsonb,
  'check_cards', '[]'::jsonb
));

select tests.ok(
  (select created_by = '00000000-0000-0000-0000-00000000b101'
          and public.is_event_staff(id)
     from public.events where slug = 'staff-owned-event'),
  'the approved staff owner can create and manage an event');

select tests.throws(
  $q$select public.staff_save_event(null, jsonb_build_object(
      'slug', 'second-staff-event', 'title', 'Second event', 'location', 'Campus',
      'starts_at', now() + interval '12 days', 'ends_at', now() + interval '13 days',
      'capacity', 10, 'status', 'registration_open', 'registration_prefix', 'SECOND',
      'fee_amount', 0, 'planning', '{}'::jsonb,
      'days', jsonb_build_array(jsonb_build_object('day_date', (current_date + 12)::text)),
      'activities', '[]'::jsonb, 'check_cards', '[]'::jsonb
    ))$q$,
  'ACTIVE_EVENT_LIMIT',
  'a lead cannot create a second active event');

select public.assign_event_staff(
  (select id from public.events where slug = 'staff-owned-event'),
  '00000000-0000-0000-0000-00000000b102'
);
select tests.ok(
  (select count(*) = 1 from public.list_event_staff(
    (select id from public.events where slug = 'staff-owned-event')
  )),
  'the event lead can assign an approved staff member to their event');

select tests.as_user('b102');
select tests.ok(
  public.is_event_staff((select id from public.events where slug = 'staff-owned-event')),
  'assigned staff receives access to that event');
select tests.throws(
  format(
    'select public.assign_event_staff(%L, %L)',
    (select id from public.events where slug = 'staff-owned-event'),
    '00000000-0000-0000-0000-00000000b103'
  ),
  'FORBIDDEN',
  'assigned staff cannot manage the event team');

select tests.as_user('b103');
select tests.ok(
  not public.is_event_staff((select id from public.events where slug = 'staff-owned-event')),
  'unassigned staff cannot access the event');
select tests.throws(
  format(
    'select public.staff_set_event_status(%L, %L)',
    (select id from public.events where slug = 'staff-owned-event'),
    'archived'
  ),
  'FORBIDDEN',
  'unassigned staff cannot change event status');

select tests.as_user('b101');
select public.staff_set_event_status(
  (select id from public.events where slug = 'staff-owned-event'),
  'archived'
);
select public.staff_save_event(null, jsonb_build_object(
  'slug', 'staff-second-event',
  'title', 'Second after cancellation',
  'location', 'Campus',
  'starts_at', now() + interval '12 days',
  'ends_at', now() + interval '13 days',
  'capacity', 10,
  'status', 'registration_open',
  'registration_prefix', 'SECOND',
  'fee_amount', 0,
  'planning', '{}'::jsonb,
  'days', jsonb_build_array(jsonb_build_object('day_date', (current_date + 12)::text)),
  'activities', '[]'::jsonb,
  'check_cards', '[]'::jsonb
));
select tests.throws(
  format(
    'select public.staff_set_event_status(%L, %L)',
    (select id from public.events where slug = 'staff-owned-event'),
    'registration_open'
  ),
  'ACTIVE_EVENT_LIMIT',
  'an archived event cannot be reactivated while another active event exists');

rollback;
\o
\echo ALL TESTS PASSED
