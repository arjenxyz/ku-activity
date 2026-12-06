# Database tests

`006_007_rls.sql` checks the RLS policies, grants and RPCs from migrations 006 and 007 as admin, student, staff and
anon. It runs in one transaction and rolls back, and stops at the first failing check. Run it only against a **local**
database, never the hosted project.

## Option A: Supabase CLI (needs Docker)

```bash
supabase start
supabase db reset            # applies migrations 001-007
psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -f supabase/tests/006_007_rls.sql
```

## Option B: plain PostgreSQL 15+

Create an empty database, run this stub, then migrations 001 to 007 in order, then the test file:

```sql
create schema auth;
create schema extensions;
create extension pgcrypto schema extensions;   -- where Supabase keeps it
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
create role authenticated; create role anon;    -- once per cluster
create function auth.uid() returns uuid language sql stable
  as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth, public to authenticated, anon;
grant execute on function auth.uid() to authenticated, anon;
-- mimic Supabase default grants
alter default privileges in schema public grant all on tables to authenticated, anon;
alter default privileges in schema public grant all on functions to authenticated, anon;
```

```bash
for f in supabase/migrations/00{1,2,3,4,5,6,7}_*.sql; do psql -v ON_ERROR_STOP=1 -d test -f "$f"; done
psql -d test -f supabase/tests/006_007_rls.sql
```

Each passing check prints `NOTICE:  ok - ...`; the run ends with `ALL TESTS PASSED`.
