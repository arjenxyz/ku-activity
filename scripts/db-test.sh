#!/usr/bin/env bash
# Apply every migration to an EMPTY local Postgres 15+ and run the SQL tests.
#
#   DATABASE_URL=postgresql://postgres:postgres@localhost:5432/ems_test npm run test:db
#
# Never point this at a hosted Supabase project: it creates stub auth/storage
# schemas and roles. Exits non-zero on any failure, including any table in
# `public` without row level security.
set -euo pipefail

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "db-test: DATABASE_URL is not set (use an empty local Postgres 15+ database)" >&2
  exit 2
fi
case "$DATABASE_URL" in
  *supabase.co*|*supabase.com*)
    echo "db-test: refusing to run against a hosted Supabase database" >&2
    exit 2
    ;;
esac

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PSQL=(psql "$DATABASE_URL" -X -q -v ON_ERROR_STOP=1)

existing=$("${PSQL[@]}" -tA -c "select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r','v','p')")
if [[ "$existing" != "0" ]]; then
  echo "db-test: database is not empty ($existing relations in public); use a fresh database" >&2
  exit 2
fi

echo "db-test: applying Supabase stubs (auth, storage, extensions, roles)"
"${PSQL[@]}" <<'SQL'
create schema if not exists auth;
create schema if not exists extensions;
create extension if not exists pgcrypto schema extensions;
create table if not exists auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
do $$ begin create role anon; exception when duplicate_object then null; end $$;
do $$ begin create role service_role bypassrls; exception when duplicate_object then null; end $$;
create or replace function auth.uid() returns uuid language sql stable
  as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth, public, extensions to authenticated, anon, service_role;
grant execute on function auth.uid() to authenticated, anon;
-- Mimic Supabase's default grants.
alter default privileges in schema public grant all on tables to authenticated, anon, service_role;
alter default privileges in schema public grant all on functions to authenticated, anon, service_role;

-- Storage stub for bucket/object policies (DB-02).
create schema if not exists storage;
create table if not exists storage.buckets (
  id text primary key,
  name text,
  public boolean default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);
create table if not exists storage.objects (
  id uuid default gen_random_uuid() primary key,
  bucket_id text,
  name text,
  owner uuid
);
alter table storage.objects enable row level security;
-- Folder segments of an object path, without the file name: 'a/b/c.pdf' -> {a,b}.
create or replace function storage.foldername(name text) returns text[]
  language sql immutable
  as $$ select (string_to_array(name, '/'))[1:greatest(coalesce(array_length(string_to_array(name, '/'), 1), 0) - 1, 0)] $$;
grant usage on schema storage to authenticated, anon, service_role;
grant all on storage.objects, storage.buckets to authenticated, anon, service_role;
grant execute on function storage.foldername(text) to authenticated, anon;
SQL

shopt -s nullglob
migrations=("$ROOT"/supabase/migrations/*.sql)
tests=("$ROOT"/supabase/tests/*.sql)

for file in "${migrations[@]}"; do
  echo "db-test: migration $(basename "$file")"
  "${PSQL[@]}" -f "$file"
done

# Older tests expect a signup to be usable right away; 017's own test turns
# account approval back on where it needs it.
"${PSQL[@]}" -c "update public.app_settings set value = 'false' where key = 'account_approval_required'"

for file in "${tests[@]}"; do
  echo "db-test: test $(basename "$file")"
  "${PSQL[@]}" -f "$file"
done

echo "db-test: checking row level security on public tables"
no_rls=$("${PSQL[@]}" -tA -c "select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where nspname = 'public' and relkind = 'r' and not relrowsecurity order by relname")
if [[ -n "$no_rls" ]]; then
  echo "db-test: FAIL: tables in public without RLS:" >&2
  while IFS= read -r table; do echo "  - $table" >&2; done <<< "$no_rls"
  exit 1
fi

echo "db-test: OK (${#migrations[@]} migrations, ${#tests[@]} test files, RLS on every public table)"
