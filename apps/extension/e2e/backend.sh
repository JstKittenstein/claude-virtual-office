#!/usr/bin/env bash
# PostgreSQL sekali pakai (Ubuntu, root, postgresql-16 + postgresql-16-cron). Tidak menyentuh Supabase.
set -euo pipefail
cd "$(dirname "$0")/.."
SB=../../supabase
BIN=/usr/lib/postgresql/16/bin; DIR=$(mktemp -d); chmod 755 "$DIR"; chown postgres "$DIR"
as_pg() { su postgres -c "$1"; }
trap 'as_pg "$BIN/pg_ctl -D $DIR/data -m immediate stop" >/dev/null 2>&1 || true; rm -rf "$DIR"' EXIT
as_pg "$BIN/initdb -D $DIR/data -A trust" >/dev/null
as_pg "$BIN/pg_ctl -D $DIR/data -l $DIR/log -w -o '-p 54996 -k $DIR -c shared_preload_libraries=pg_cron -c cron.database_name=cvo -c cron.host=$DIR -c wal_level=logical' start" >/dev/null
psql -h "$DIR" -p 54996 -U postgres -qc "create database cvo"
export CVO_PSQL="-h $DIR -p 54996 -U postgres -d cvo"
for f in "$SB"/tests/00_local_stub.sql "$SB"/migrations/*.sql; do psql $CVO_PSQL -v ON_ERROR_STOP=1 -qf "$f" >/dev/null; done
CVO_BACKEND=real npx tsx e2e/run.mjs
