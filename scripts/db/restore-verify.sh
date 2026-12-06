#!/usr/bin/env bash
# Restore a backup made by backup.sh into a SCRATCH database and check it
# (OPS-01). Prints PASS or FAIL and exits 0 / 1 (2 = usage error).
#
#   RESTORE_DB_URL=postgresql://supabase_admin:postgres@127.0.0.1:54329/postgres \
#   BACKUP_SOURCE=~/bulusuruz-backups \
#   BACKUP_AGE_IDENTITY_FILE=~/keys/bulusuruz-backup.key \
#   bash scripts/db/restore-verify.sh
#
# Environment:
#   RESTORE_DB_URL            required. An EMPTY scratch database, connected
#                             as a superuser. Best: the supabase/postgres
#                             Docker image (it has the auth and storage
#                             schemas, Supabase roles and extensions), e.g.
#                             docker run -d -p 54329:5432 -e POSTGRES_PASSWORD=postgres supabase/postgres:17.6.1.054
#                             and user supabase_admin. Hosted Supabase
#                             databases are refused unless
#                             RESTORE_ALLOW_HOSTED=yes (a THROWAWAY project
#                             only, never production).
#   BACKUP_SOURCE             a backup folder (unencrypted, with
#                             manifest.txt), one .tar.gz.age file, or a
#                             folder of .tar.gz.age files (newest is used).
#   BACKUP_AGE_IDENTITY_FILE  age private key file, for .age input.
#   VERIFY_SHOW_DETAILS=0|1   print table names, counts and problem details
#                             (default 1, but 0 when CI=true: CI logs of a
#                             public repository are public).
#
# Steps: checksums -> roles.sql + schema.sql -> stub any auth/storage table or
# column the scratch image lacks -> data.sql (triggers off, as Supabase
# documents) -> validate.sql -> row counts vs manifest -> Storage files vs
# storage.objects.
set -euo pipefail
set +x
umask 077

log() { printf 'restore-verify: %s\n' "$*" >&2; }
die() { printf 'restore-verify: ERROR: %s\n' "$1" >&2; printf 'FAIL\n'; exit "${2:-1}"; }

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
[[ -n "${RESTORE_DB_URL:-}" ]] || die "RESTORE_DB_URL is not set" 2
[[ -n "${BACKUP_SOURCE:-}" ]] || die "BACKUP_SOURCE is not set" 2
case "$RESTORE_DB_URL" in
  *supabase.co*|*supabase.com*)
    [[ "${RESTORE_ALLOW_HOSTED:-}" == "yes" ]] \
      || die "refusing a hosted Supabase database; use a local scratch database (or RESTORE_ALLOW_HOSTED=yes for a throwaway project)" 2
    ;;
esac
if [[ -z "${VERIFY_SHOW_DETAILS:-}" ]]; then
  if [[ "${CI:-}" == "true" ]]; then VERIFY_SHOW_DETAILS=0; else VERIFY_SHOW_DETAILS=1; fi
fi
for tool in psql sha256sum awk tar sort comm; do
  command -v "$tool" >/dev/null || die "'$tool' is not installed" 2
done

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
PSQL=(psql "$RESTORE_DB_URL" -X -q -v ON_ERROR_STOP=1)

# ---------------------------------------------------------------------------
# 1. Locate and unpack the backup
# ---------------------------------------------------------------------------
src="$BACKUP_SOURCE"
if [[ -d "$src" && ! -f "$src/manifest.txt" ]]; then
  latest="$(find "$src" -maxdepth 1 -type f -name '*.tar.gz.age' | sort | tail -n 1)"
  [[ -n "$latest" ]] || die "no manifest.txt and no *.tar.gz.age in BACKUP_SOURCE" 2
  src="$latest"
fi
if [[ -f "$src" ]]; then
  command -v age >/dev/null || die "'age' is not installed" 2
  [[ -n "${BACKUP_AGE_IDENTITY_FILE:-}" && -f "${BACKUP_AGE_IDENTITY_FILE:-}" ]] \
    || die "BACKUP_AGE_IDENTITY_FILE must point to the age private key file" 2
  log "decrypting $(basename "$src")"
  mkdir "$tmp/backup"
  age -d -i "$BACKUP_AGE_IDENTITY_FILE" "$src" | tar -xzf - --no-same-owner -C "$tmp/backup" \
    || die "could not decrypt or unpack the backup"
  dir="$tmp/backup"
else
  dir="$src"
fi
manifest="$dir/manifest.txt"
[[ -f "$manifest" ]] || die "manifest.txt missing"
grep -qx 'format bulusuruz-backup/1' "$manifest" || die "unknown backup format"
log "backup $(awk '$1=="created_at"{print $2}' "$manifest"), storage $(awk '$1=="storage"{print $2}' "$manifest")"

fail=0
problem() { fail=1; log "PROBLEM: $*"; }

# ---------------------------------------------------------------------------
# 2. Checksums
# ---------------------------------------------------------------------------
while read -r _ f sum bytes; do
  [[ -f "$dir/$f" ]] || { problem "file $f missing"; continue; }
  [[ "$(sha256sum "$dir/$f" | awk '{print $1}')" == "$sum" ]] || problem "checksum mismatch: $f"
done < <(grep '^file ' "$manifest")
((fail == 0)) || die "backup files are damaged"
log "checksums OK"

# ---------------------------------------------------------------------------
# 3. Restore
# ---------------------------------------------------------------------------
[[ "$("${PSQL[@]}" -tAc 'select rolsuper from pg_roles where rolname = current_user')" == "t" ]] \
  || die "RESTORE_DB_URL must connect as a superuser (data.sql disables triggers)" 2
existing="$("${PSQL[@]}" -tAc "select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r','p','v')")"
[[ "$existing" == "0" ]] || die "scratch database is not empty ($existing relations in public)" 2

log "restoring roles and schema"
"${PSQL[@]}" --single-transaction -f "$dir/roles.sql" -f "$dir/schema.sql" >"$tmp/schema.log" 2>&1 \
  || { tail -n 5 "$tmp/schema.log" >&2; die "schema restore failed"; }

# Platform tables (auth.*, storage.*, ...) are not in schema.sql. The scratch
# image has older versions of them: add any table, column or sequence that
# data.sql needs, as text, and let columns the dump does not fill be NULL.
awk '
  function q(s) { gsub(/\x27/, "\x27\x27", s); return "\x27" s "\x27" }
  /^COPY "[^"]+"\."[^"]+" \(.*\) FROM stdin;$/ {
    line = $0
    match(line, /^COPY "[^"]+"\."[^"]+"/); head = substr(line, 6, RLENGTH - 5)
    split(head, parts, /"\."/); s = parts[1]; t = parts[2]; gsub(/"/, "", s); gsub(/"/, "", t)
    if (s == "public") next
    cols = line; sub(/^[^(]*\(/, "", cols); sub(/\) FROM stdin;$/, "", cols)
    n = split(cols, arr, /", "/); list = ""
    for (i = 1; i <= n; i++) { c = arr[i]; gsub(/^"|"$/, "", c); list = list (i > 1 ? "," : "") q(c) }
    printf "select pg_temp.ensure_table(%s, %s, array[%s]::text[]);\n", q(s), q(t), list
  }
  /^SELECT pg_catalog\.setval\(\x27"[^"]+"\."[^"]+"\x27/ {
    match($0, /\x27"[^"]+"\."[^"]+"\x27/); seq = substr($0, RSTART + 1, RLENGTH - 2)
    split(seq, parts, /"\."/); s = parts[1]; n2 = parts[2]; gsub(/"/, "", s); gsub(/"/, "", n2)
    if (s != "public") printf "select pg_temp.ensure_sequence(%s, %s);\n", q(s), q(n2)
  }
' "$dir/data.sql" > "$tmp/prepare-calls.sql"

cat > "$tmp/prepare.sql" <<'SQL'
create function pg_temp.ensure_table(s text, t text, cols text[]) returns void
language plpgsql as $$
declare
  c text;
  rel regclass;
begin
  execute format('create schema if not exists %I', s);
  rel := to_regclass(format('%I.%I', s, t));
  if rel is null then
    execute format('create table %I.%I ()', s, t);
    rel := to_regclass(format('%I.%I', s, t));
  end if;
  foreach c in array cols loop
    if not exists (select 1 from pg_attribute where attrelid = rel and attname = c and not attisdropped) then
      execute format('alter table %I.%I add column %I text', s, t, c);
    end if;
  end loop;
  for c in
    select attname from pg_attribute
     where attrelid = rel and attnum > 0 and not attisdropped and attnotnull
       and not atthasdef and attgenerated = '' and attidentity = '' and attname <> all (cols)
  loop
    begin
      execute format('alter table %I.%I alter column %I drop not null', s, t, c);
    exception when others then null; -- primary key column: leave it
    end;
  end loop;
end $$;
create function pg_temp.ensure_sequence(s text, n text) returns void
language plpgsql as $$
begin
  execute format('create schema if not exists %I', s);
  execute format('create sequence if not exists %I.%I', s, n);
end $$;
SQL
cat "$tmp/prepare-calls.sql" >> "$tmp/prepare.sql"
"${PSQL[@]}" --single-transaction -f "$tmp/prepare.sql" >"$tmp/prepare.log" 2>&1 \
  || { tail -n 5 "$tmp/prepare.log" >&2; die "could not prepare platform tables"; }

log "restoring data"
"${PSQL[@]}" --single-transaction -f "$dir/data.sql" >"$tmp/data.log" 2>&1 \
  || { tail -n 5 "$tmp/data.log" | cut -c1-200 >&2; die "data restore failed"; }

# ---------------------------------------------------------------------------
# 4. validate.sql
# ---------------------------------------------------------------------------
"${PSQL[@]}" -tA -F $'\t' -f "$ROOT/scripts/db/validate.sql" > "$tmp/validate.tsv" 2>"$tmp/validate.log" \
  || { tail -n 5 "$tmp/validate.log" >&2; die "validate.sql failed to run"; }
problems="$(awk -F'\t' '$1=="problem"' "$tmp/validate.tsv" | wc -l | tr -d ' ')"
if [[ "$problems" != "0" ]]; then
  fail=1
  log "validate.sql: $problems problem rows"
  if [[ "$VERIFY_SHOW_DETAILS" == "1" ]]; then
    awk -F'\t' '$1=="problem"{print "  " $2 ": " $3}' "$tmp/validate.tsv" >&2
  else
    awk -F'\t' '$1=="problem"{print "  " $2}' "$tmp/validate.tsv" | sort | uniq -c >&2
  fi
else
  log "validate.sql: 0 problems"
fi

# ---------------------------------------------------------------------------
# 5. Row counts against the manifest
# ---------------------------------------------------------------------------
checked=0
while read -r _ table expected; do
  s="${table%%.*}"; t="${table#*.}"
  got="$("${PSQL[@]}" -tAc "select count(*) from \"${s//\"/\"\"}\".\"${t//\"/\"\"}\"" 2>/dev/null || echo error)"
  checked=$((checked + 1))
  if [[ "$got" != "$expected" ]]; then
    if [[ "$VERIFY_SHOW_DETAILS" == "1" ]]; then
      problem "row count $table: backup $expected, restored $got"
    else
      problem "row count mismatch in $s schema"
    fi
  elif [[ "$VERIFY_SHOW_DETAILS" == "1" ]]; then
    printf '  %-45s %s\n' "$table" "$got" >&2
  fi
done < <(grep '^rows ' "$manifest")
log "row counts: $checked tables compared"

# ---------------------------------------------------------------------------
# 6. Storage files
# ---------------------------------------------------------------------------
if [[ "$(awk '$1=="storage"{print $2}' "$manifest")" == "included" ]]; then
  index="$dir/storage-index.tsv"
  bad="$(awk -F'\t' 'NR>1 && $5!="ok"' "$index" | wc -l | tr -d ' ')"
  ((bad == 0)) || problem "$bad Storage objects are in the database but were not in Storage at backup time"
  awk -F'\t' 'NR>1 && $5=="ok"{print $1 "\t" $2 "\t" $3}' "$index" > "$tmp/ok.tsv"
  while IFS=$'\t' read -r bucket path sum; do
    f="$dir/storage/$bucket/$path"
    if [[ ! -f "$f" ]] || [[ "$(sha256sum "$f" | awk '{print $1}')" != "$sum" ]]; then
      problem "Storage file missing or damaged in the backup (bucket $bucket)"
    fi
  done < "$tmp/ok.tsv"
  buckets="$(awk -F'\t' 'NR>1{print $1}' "$index" | sort -u | sed "s/.*/'&'/" | paste -sd, -)"
  if [[ -n "$buckets" ]]; then
    "${PSQL[@]}" -tA -F $'\t' -c "select bucket_id, name from storage.objects where bucket_id in ($buckets) order by 1, 2" \
      | LC_ALL=C sort > "$tmp/db-objects.tsv"
    cut -f1,2 "$tmp/ok.tsv" | LC_ALL=C sort > "$tmp/file-objects.tsv"
    without_file="$(LC_ALL=C comm -23 "$tmp/db-objects.tsv" "$tmp/file-objects.tsv" | wc -l | tr -d ' ')"
    ((without_file == 0)) || problem "$without_file storage.objects rows have no file in the backup"
  fi
  log "storage: $(wc -l < "$tmp/ok.tsv" | tr -d ' ') files verified"
else
  log "storage: not in this backup (database only)"
fi

if ((fail == 0)); then
  printf 'PASS\n'
else
  printf 'FAIL\n'
  exit 1
fi
