#!/usr/bin/env bash
# Encrypted backup of a Buluşuruz Supabase project (OPS-01).
#
# Produces ONE file: <BACKUP_DIR>/<label>-<UTC timestamp>.tar.gz.age, holding
#   roles.sql, schema.sql, data.sql   `supabase db dump` (roles, schema, data)
#   storage/<bucket>/<object path>    files of the Storage buckets (optional)
#   storage-index.tsv                 bucket, path, sha256, bytes, status
#   manifest.txt                      checksums and per-table row counts
# encrypted with `age` to the public key(s) in BACKUP_AGE_RECIPIENT. Without
# the matching private key nobody can read it; keep that key offline.
#
# Credentials come only from the environment and are never printed:
#   SUPABASE_DB_URL            required. Postgres URL of the project. From
#                              GitHub Actions use the "Session pooler" URL
#                              (IPv4); the direct db.<ref>.supabase.co host
#                              is IPv6 only on the Free plan.
#   BACKUP_AGE_RECIPIENT       required. age public key(s) "age1...",
#                              separated by commas or spaces.
#   SUPABASE_URL               https://<ref>.supabase.co  (storage only)
#   SUPABASE_SERVICE_ROLE_KEY  service role / secret key  (storage only)
# Options:
#   BACKUP_STORAGE=1|0         copy Storage files (default 1)
#   BACKUP_BUCKETS             default "receipts public-assets"
#   BACKUP_DIR                 output folder (default $HOME/bulusuruz-backups)
#   BACKUP_LABEL               file name prefix (default "bulusuruz")
#   BACKUP_KEEP_PLAIN_DIR      keep the unencrypted files in this NEW folder
#                              (CI restore check only; never upload it)
#   SUPABASE_CLI               Supabase CLI command (default "supabase"; it
#                              runs pg_dump in Docker, so Docker must run)
#
# Exit code 0 only when the dump, every Storage download that exists and the
# encryption all succeeded. Objects listed in the database but missing in
# Storage are recorded as "missing" (restore-verify.sh then reports FAIL).
set -euo pipefail
set +x
umask 077

log() { printf 'backup: %s\n' "$*" >&2; }
die() { printf 'backup: ERROR: %s\n' "$1" >&2; exit "${2:-1}"; }

[[ -n "${SUPABASE_DB_URL:-}" ]] || die "SUPABASE_DB_URL is not set" 2
[[ -n "${BACKUP_AGE_RECIPIENT:-}" ]] || die "BACKUP_AGE_RECIPIENT is not set (age public key, age1...)" 2

BACKUP_STORAGE="${BACKUP_STORAGE:-1}"
BACKUP_BUCKETS="${BACKUP_BUCKETS:-receipts public-assets}"
BACKUP_DIR="${BACKUP_DIR:-$HOME/bulusuruz-backups}"
BACKUP_LABEL="${BACKUP_LABEL:-bulusuruz}"
[[ "$BACKUP_LABEL" =~ ^[A-Za-z0-9._-]+$ ]] || die "BACKUP_LABEL may hold only letters, digits, '.', '_' and '-'" 2
for b in $BACKUP_BUCKETS; do
  [[ "$b" =~ ^[a-z0-9_-]+$ ]] || die "invalid bucket name in BACKUP_BUCKETS" 2
done
read -r -a SUPABASE_CLI_CMD <<< "${SUPABASE_CLI:-supabase}"

# Recipients: every entry must look like an age (or ssh) public key, never a
# private key. AGE-SECRET-KEY-... pasted by mistake is refused.
recipients=()
for r in ${BACKUP_AGE_RECIPIENT//,/ }; do
  case "$r" in
    AGE-SECRET-KEY-*) die "BACKUP_AGE_RECIPIENT holds a PRIVATE key; use the public key (age1...)" 2 ;;
    age1*) recipients+=(-r "$r") ;;
    *) die "BACKUP_AGE_RECIPIENT entry is not an age public key" 2 ;;
  esac
done
((${#recipients[@]} > 0)) || die "BACKUP_AGE_RECIPIENT is empty" 2

for tool in age tar sha256sum awk; do
  command -v "$tool" >/dev/null || die "'$tool' is not installed" 2
done
command -v "${SUPABASE_CLI_CMD[0]}" >/dev/null || die "Supabase CLI '${SUPABASE_CLI_CMD[0]}' not found" 2
if [[ "$BACKUP_STORAGE" == "1" ]]; then
  [[ -n "${SUPABASE_URL:-}" ]] || die "SUPABASE_URL is not set (or set BACKUP_STORAGE=0)" 2
  [[ -n "${SUPABASE_SERVICE_ROLE_KEY:-}" ]] || die "SUPABASE_SERVICE_ROLE_KEY is not set (or set BACKUP_STORAGE=0)" 2
  for tool in psql curl jq; do
    command -v "$tool" >/dev/null || die "'$tool' is not installed (needed for Storage)" 2
  done
fi

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
name="${BACKUP_LABEL}-${stamp}"
mkdir -p "$BACKUP_DIR"
out="$BACKUP_DIR/$name.tar.gz.age"

secret_dir="$(mktemp -d)"
if [[ -n "${BACKUP_KEEP_PLAIN_DIR:-}" ]]; then
  [[ ! -e "$BACKUP_KEEP_PLAIN_DIR" ]] || die "BACKUP_KEEP_PLAIN_DIR already exists; give a new path" 2
  mkdir -p "$BACKUP_KEEP_PLAIN_DIR"
  work="$(cd "$BACKUP_KEEP_PLAIN_DIR" && pwd)"
  keep_plain=1
else
  work="$(mktemp -d)"
  keep_plain=0
fi
cleanup() {
  rm -rf "$secret_dir"
  if [[ "$keep_plain" == "0" ]]; then rm -rf "$work"; fi
  rm -f "$out.partial"
}
trap cleanup EXIT

# ---------------------------------------------------------------------------
# 1. Database: roles, schema, data (the format Supabase documents for restore)
# ---------------------------------------------------------------------------
dump() { # <file> [flags...]
  local file="$1"; shift
  log "dumping $file"
  if ! "${SUPABASE_CLI_CMD[@]}" db dump --remote="$SUPABASE_DB_URL" "$@" -f "$work/$file" \
       >"$secret_dir/cli.log" 2>&1; then
    # The CLI log can contain the host name; print only its last error line,
    # with anything that looks like a URL or password removed.
    tail -n 3 "$secret_dir/cli.log" | sed -E 's#[a-z]+://[^ ]+#<url>#g; s#(password|PGPASSWORD)=[^ ]+#\1=<hidden>#gI' >&2
    die "supabase db dump failed for $file"
  fi
  [[ -s "$work/$file" ]] || die "$file is empty"
}
dump roles.sql --role-only
dump schema.sql
dump data.sql --data-only --use-copy

# ---------------------------------------------------------------------------
# 2. Storage files (database backups never contain them)
# ---------------------------------------------------------------------------
printf 'bucket\tpath\tsha256\tbytes\tstatus\n' > "$work/storage-index.tsv"
if [[ "$BACKUP_STORAGE" == "1" ]]; then
  # Header file keeps the key off the command line and out of logs.
  printf 'apikey: %s\nAuthorization: Bearer %s\n' "$SUPABASE_SERVICE_ROLE_KEY" "$SUPABASE_SERVICE_ROLE_KEY" \
    > "$secret_dir/headers"
  base="${SUPABASE_URL%/}/storage/v1/object/authenticated"
  bucket_list="$(printf "'%s'," $BACKUP_BUCKETS)"
  bucket_list="${bucket_list%,}"
  # Names come from storage.objects; one per line, tab separated.
  psql "$SUPABASE_DB_URL" -X -q -At -F $'\t' -v ON_ERROR_STOP=1 \
    -c "select bucket_id, name from storage.objects where bucket_id in ($bucket_list) and name is not null order by 1, 2" \
    > "$secret_dir/objects.tsv" 2>"$secret_dir/psql.log" \
    || die "could not list storage.objects"
  total=0; missing=0
  while IFS=$'\t' read -r bucket objname; do
    [[ -n "$bucket" ]] || continue
    # Refuse names that could escape the backup folder or break the index.
    if [[ "$objname" == /* || "$objname" == *..* || "$objname" =~ [[:cntrl:]] ]]; then
      printf '%s\t%s\t\t0\tunsafe-name\n' "$bucket" "$(printf '%s' "$objname" | tr -d '[:cntrl:]')" >> "$work/storage-index.tsv"
      missing=$((missing + 1)); continue
    fi
    dest="$work/storage/$bucket/$objname"
    mkdir -p "$(dirname "$dest")"
    encoded="$(jq -rn --arg p "$objname" '$p | split("/") | map(@uri) | join("/")')"
    code="$(curl -sS --retry 3 --retry-delay 2 --max-time 120 -H @"$secret_dir/headers" \
              -o "$dest" -w '%{http_code}' "$base/$bucket/$encoded" 2>>"$secret_dir/curl.log" || true)"
    if [[ "$code" == "200" ]]; then
      sum="$(sha256sum "$dest" | awk '{print $1}')"
      bytes="$(wc -c < "$dest" | tr -d ' ')"
      printf '%s\t%s\t%s\t%s\tok\n' "$bucket" "$objname" "$sum" "$bytes" >> "$work/storage-index.tsv"
    elif [[ "$code" == "400" || "$code" == "404" ]]; then
      rm -f "$dest"
      printf '%s\t%s\t\t0\tmissing\n' "$bucket" "$objname" >> "$work/storage-index.tsv"
      missing=$((missing + 1))
    else
      die "Storage download failed (HTTP ${code:-none}) for an object in bucket '$bucket'"
    fi
    total=$((total + 1))
  done < "$secret_dir/objects.tsv"
  log "storage: $((total - missing)) of $total objects copied from buckets: $BACKUP_BUCKETS"
  ((missing == 0)) || log "WARNING: $missing objects are listed in the database but missing in Storage"
  storage_state="included"
else
  log "storage: skipped (BACKUP_STORAGE=0)"
  storage_state="skipped"
fi

# ---------------------------------------------------------------------------
# 3. Manifest: checksums + row counts taken from data.sql itself, so they
#    match the dump's own snapshot exactly.
# ---------------------------------------------------------------------------
{
  echo "format bulusuruz-backup/1"
  echo "created_at $stamp"
  echo "label $BACKUP_LABEL"
  echo "cli $("${SUPABASE_CLI_CMD[@]}" --version 2>/dev/null | head -n1 | tr -d '\r')"
  echo "storage $storage_state"
  for f in roles.sql schema.sql data.sql storage-index.tsv; do
    echo "file $f $(sha256sum "$work/$f" | awk '{print $1}') $(wc -c < "$work/$f" | tr -d ' ')"
  done
  # COPY text format keeps one row per line (newlines are escaped as \n).
  awk '
    /^COPY "[^"]+"\."[^"]+" .*FROM stdin;$/ {
      match($0, /^COPY "[^"]+"\."[^"]+"/)
      t = substr($0, 6, RLENGTH - 5); gsub(/"/, "", t); n = 0; inside = 1; next
    }
    inside && $0 == "\\." { print "rows " t " " n; inside = 0; next }
    inside { n++ }
  ' "$work/data.sql"
} > "$work/manifest.txt"
tables="$(grep -c '^rows ' "$work/manifest.txt" || true)"
log "data: $tables tables in the dump"

# ---------------------------------------------------------------------------
# 4. Compress and encrypt. Only the .age file leaves this machine.
# ---------------------------------------------------------------------------
tar -C "$work" -czf - . | age "${recipients[@]}" -o "$out.partial"
mv "$out.partial" "$out"
log "wrote $(basename "$out") ($(wc -c < "$out" | tr -d ' ') bytes, encrypted)"
printf '%s\n' "$out"
