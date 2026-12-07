#!/usr/bin/env bash
# Real two-session concurrency check for WAIT-01 (not part of CI).
# Needs a LOCAL database that already has every migration applied
# (for example right after `npm run test:db`, which rolls its fixtures back).
#
#   DATABASE_URL=postgresql://postgres@localhost:5432/ems_test bash tests/waitlist/concurrency.sh
#
# Two admins cancel two different seats of a full event at the same moment.
# Expected: two different people from the line are promoted and the event is
# never over capacity.
set -euo pipefail
case "${DATABASE_URL:-}" in
  ""|*supabase.co*|*supabase.com*) echo "set DATABASE_URL to a local database" >&2; exit 2 ;;
esac
PSQL=(psql "$DATABASE_URL" -X -q -v ON_ERROR_STOP=1 -tA)
U() { local m="${1/s/c}"; printf '00000000-0000-0000-0000-0000000009%s' "$m"; }

"${PSQL[@]}" <<SQL >/dev/null
delete from auth.users where id::text like '00000000-0000-0000-0000-0000000009%';
delete from public.events where slug = 'conc';
insert into auth.users (id, email, raw_user_meta_data) values
  ('$(U a1)', 'ca@test.local', '{}'), ('$(U a2)', 'cb@test.local', '{}'),
  ('$(U s1)', 'c1@test.local', '{}'), ('$(U s2)', 'c2@test.local', '{}'),
  ('$(U s3)', 'c3@test.local', '{}'), ('$(U s4)', 'c4@test.local', '{}'),
  ('$(U s5)', 'c5@test.local', '{}');
update public.profiles set role = 'admin' where id in ('$(U a1)', '$(U a2)');
set role authenticated;
select set_config('request.jwt.claim.sub', '$(U a1)', false);
select public.admin_save_event(null, jsonb_build_object('slug', 'conc', 'title', 'Eşzamanlılık', 'status', 'registration_open',
  'capacity', 2, 'starts_at', now() + interval '5 days', 'ends_at', now() + interval '5 days 1 hour',
  'days', jsonb_build_array(jsonb_build_object('day_date', (current_date + 5)::text))));
select set_config('request.jwt.claim.sub', '$(U s1)', false);
select public.register_for_event((select id from events where slug='conc'), array(select d.id from event_days d join events e on e.id=d.event_id where e.slug='conc'), '{}', '{}', 'conc-h1', 'e', 'EMS-CCCCC2'::text);
select set_config('request.jwt.claim.sub', '$(U s2)', false);
select public.register_for_event((select id from events where slug='conc'), array(select d.id from event_days d join events e on e.id=d.event_id where e.slug='conc'), '{}', '{}', 'conc-h2', 'e', 'EMS-CCCCC3'::text);
SQL
for s in s3 s4 s5; do
  "${PSQL[@]}" -c "set role authenticated; select set_config('request.jwt.claim.sub', '$(U $s)', false);
    select public.join_waitlist((select id from events where slug='conc'), array(select d.id from event_days d join events e on e.id=d.event_id where e.slug='conc'));" >/dev/null
done

cancel() {  # $1 admin, $2 student whose seat is cancelled
  "${PSQL[@]}" <<SQL >/dev/null
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '$(U $1)', true);
select public.cancel_registration(r.id) from event_registrations r join events e on e.id = r.event_id
 where e.slug = 'conc' and r.profile_id = '$(U $2)';
select pg_sleep(1);   -- hold the transaction open so the other session overlaps
commit;
SQL
}
cancel a1 s1 & cancel a2 s2 & wait

result=$("${PSQL[@]}" -c "select count(*) filter (where r.status <> 'cancelled') || ' ' ||
  count(distinct r.profile_id) filter (where r.status <> 'cancelled' and r.profile_id in ('$(U s3)', '$(U s4)')) || ' ' ||
  (select status from event_waitlist w where w.profile_id = '$(U s5)' and w.event_id = e.id)
  from events e join event_registrations r on r.event_id = e.id where e.slug = 'conc' group by e.id")
echo "active / promoted-distinct / third-in-line: $result"
"${PSQL[@]}" -c "delete from public.events where slug = 'conc'; delete from auth.users where id::text like '00000000-0000-0000-0000-0000000009%';" >/dev/null
if [[ "$result" == "2 2 waiting" ]]; then echo "concurrency: OK"; else echo "concurrency: FAIL" >&2; exit 1; fi
