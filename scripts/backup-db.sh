#!/usr/bin/env bash
# Logical Postgres backup for Supabase (physical dashboard backups are not downloadable).
# Requires SUPABASE_DB_PASSWORD in .env.local — Database password from the dashboard,
# not the service role key. Never commit that password.

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="${ENV_FILE:-$ROOT/.env.local}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing $ENV_FILE" >&2
  exit 1
fi

while IFS= read -r line || [[ -n "$line" ]]; do
  line="${line%$'\r'}"
  [[ "$line" =~ ^# ]] && continue
  [[ "$line" != *=* ]] && continue
  case "${line%%=*}" in
    NEXT_PUBLIC_SUPABASE_URL | SUPABASE_PROJECT_REF | NEXT_PUBLIC_SUPABASE_PROJECT_REF | SUPABASE_DB_PASSWORD | SUPABASE_DATABASE_URL)
      export "$line"
      ;;
  esac
done <"$ENV_FILE"

REF="${SUPABASE_PROJECT_REF:-${NEXT_PUBLIC_SUPABASE_PROJECT_REF:-}}"
if [[ -z "$REF" && -n "${NEXT_PUBLIC_SUPABASE_URL:-}" ]]; then
  REF="$(echo "$NEXT_PUBLIC_SUPABASE_URL" | sed -n 's#https://\([^.]*\)\.supabase\.co.*#\1#p')"
fi

if [[ -z "$REF" ]]; then
  echo "Set SUPABASE_PROJECT_REF or NEXT_PUBLIC_SUPABASE_URL in $ENV_FILE" >&2
  exit 1
fi

if [[ -z "${SUPABASE_DB_PASSWORD:-}" ]]; then
  echo "Add SUPABASE_DB_PASSWORD to $ENV_FILE (Supabase → Project Settings → Database → reset/copy password)." >&2
  exit 1
fi

PG_DUMP="${PG_DUMP:-}"
if [[ -z "$PG_DUMP" ]]; then
  if command -v pg_dump >/dev/null 2>&1; then
    PG_DUMP="pg_dump"
  elif [[ -x /opt/homebrew/opt/libpq/bin/pg_dump ]]; then
    PG_DUMP="/opt/homebrew/opt/libpq/bin/pg_dump"
  elif [[ -x /usr/local/opt/libpq/bin/pg_dump ]]; then
    PG_DUMP="/usr/local/opt/libpq/bin/pg_dump"
  else
    echo "Install pg_dump: brew install libpq && brew link --force libpq" >&2
    exit 1
  fi
fi

STAMP="$(date +%Y%m%d-%H%M%S)"
OUT_DIR="${BACKUP_DIR:-$HOME/backups/all4ruse-$STAMP}"
mkdir -p "$OUT_DIR"

DUMP_FILE="$OUT_DIR/all4ruse-${STAMP}.dump"

if [[ -n "${SUPABASE_DATABASE_URL:-}" ]]; then
  CONN="$SUPABASE_DATABASE_URL"
else
  ENC_PASS="$(SUPABASE_DB_PASSWORD="$SUPABASE_DB_PASSWORD" python3 -c 'import os, urllib.parse; print(urllib.parse.quote(os.environ["SUPABASE_DB_PASSWORD"], safe=""))')"
  CONN="postgresql://postgres:${ENC_PASS}@db.${REF}.supabase.co:5432/postgres"
fi

echo "Backing up project $REF → $DUMP_FILE"

"$PG_DUMP" "$CONN" --format=custom --no-owner --no-acl --file="$DUMP_FILE"

BYTES="$(wc -c <"$DUMP_FILE" | tr -d ' ')"
if [[ "$BYTES" -lt 10000 ]]; then
  echo "Backup file looks too small ($BYTES bytes) — check password and network." >&2
  exit 1
fi

# Optional human-readable schema+data for spot checks (small metadata only)
"$PG_DUMP" "$CONN" --schema-only --no-owner --no-acl --file="$OUT_DIR/schema-${STAMP}.sql" 2>/dev/null || true

cat >"$OUT_DIR/README.txt" <<EOF
All4Ruse Supabase logical backup
Created: $STAMP
Project ref: $REF
Main file: $(basename "$DUMP_FILE") (pg_restore)

Restore example (into empty Postgres):
  pg_restore --no-owner --no-acl --dbname="postgresql://..." "$DUMP_FILE"

Storage buckets (images) are NOT in this dump — they remain in Supabase Storage.
EOF

ls -lh "$OUT_DIR"
echo "Done."