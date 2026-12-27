#!/usr/bin/env bash
# Disposable local test run (Ubuntu, root). Needs postgresql-16 and postgresql-16-cron,
# plus deno and postgrest on PATH (or set DENO / POSTGREST). Never points at Supabase.
set -euo pipefail
cd "$(dirname "$0")/.."
DENO=${DENO:-deno}; POSTGREST=${POSTGREST:-postgrest}
BIN=/usr/lib/postgresql/16/bin; DIR=$(mktemp -d); chown postgres "$DIR"
as_pg() { su postgres -c "$1"; }
cleanup() { [ -n "${PID:-}" ] && kill "$PID" 2>/dev/null; as_pg "$BIN/pg_ctl -D $DIR/data -m immediate stop" >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT

as_pg "$BIN/initdb -D $DIR/data -A trust" >/dev/null
as_pg "$BIN/pg_ctl -D $DIR/data -l $DIR/log -w -o '-p 54997 -k $DIR -c shared_preload_libraries=pg_cron -c cron.database_name=cvo -c cron.host=$DIR -c wal_level=logical' start" >/dev/null
PSQL="psql -h $DIR -p 54997 -U postgres -v ON_ERROR_STOP=1 -q"
$PSQL -c "create database cvo"
PSQL="$PSQL -d cvo"
$PSQL -f tests/00_local_stub.sql
for f in migrations/*.sql; do echo "migrate $f"; $PSQL -f "$f" >/dev/null; done
echo "re-run idempotent migrations"; for f in migrations/*_{realtime,cron,seed_employees}.sql; do $PSQL -f "$f" >/dev/null; done

echo "== database tests"
$PSQL -f tests/01_database_test.sql 2>&1 | grep -E "PASS|FAIL|ERROR" | sed 's/^.*NOTICE:  //'

echo "== concurrency: 40 parallel heartbeats on one device"
$PSQL <<'SQL' >/dev/null
insert into auth.users values ('00000000-0000-0000-0000-0000000000e2');
insert into app_admins values ('00000000-0000-0000-0000-0000000000e2');
select create_pairing_code('00000000-0000-0000-0000-0000000000e2', id, repeat('a',64)) from employees where desk_number=4;
select redeem_pairing_code(repeat('a',64), repeat('b',64), null);
SQL
DEVICE=$($PSQL -tAc "select id from extension_devices where token_hash=repeat('b',64)")
for i in $(seq 40); do
  S=$([ $((i % 2)) = 0 ] && echo idle || echo working)
  $PSQL -tAc "select record_heartbeat(repeat('b',64),'$DEVICE','$S',clock_timestamp())" >/dev/null &
done; wait
$PSQL -tAc "select case when count(*) filter (where ended_at is null)=1 then 'PASS: exactly one open interval' else 'FAIL' end from activity_logs where employee_id=(select employee_id from extension_devices where id='$DEVICE')"
$PSQL -tAc "select case when not exists (select 1 from (select started_at, lag(ended_at) over (order by started_at, ended_at nulls last) p from activity_logs) x where p is not null and p > started_at) then 'PASS: no overlapping intervals' else 'FAIL: overlap' end"

echo "== real pg_cron offline detection (about 75 s)"
$PSQL -tAc "select record_heartbeat(repeat('b',64),'$DEVICE','working',clock_timestamp())" >/dev/null
sleep 75
$PSQL -tAc "select case when s.status='offline' then 'PASS: cron set offline; interval ended '||round(extract(epoch from s.status_since-s.last_seen))||' s after last heartbeat' else 'FAIL: still '||s.status end from employee_status s join extension_devices d using(employee_id) where d.id='$DEVICE'"

echo "== handler tests"; "$DENO" test -q tests/handlers_test.ts
echo "== end-to-end over HTTP"
cat > "$DIR/pgrst.conf" <<CONF
db-uri = "postgres://authenticator:local@127.0.0.1:54997/cvo"
db-schemas = "public"
db-anon-role = "anon"
jwt-secret = "local-test-secret-at-least-32-characters!!"
server-port = 54998
CONF
"$POSTGREST" "$DIR/pgrst.conf" >"$DIR/pgrst.log" 2>&1 & PID=$!
sleep 2
E2E_EMPLOYEE_ID=$($PSQL -tAc "select id from employees where desk_number=5") "$DENO" test -q -A tests/e2e_test.ts
echo "== type check"; "$DENO" check functions/*/index.ts tests/*.ts && echo "PASS: deno check"
