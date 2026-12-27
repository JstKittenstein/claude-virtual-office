-- Run on a freshly migrated LOCAL database. Fails on the first broken assertion.
\set ON_ERROR_STOP on
begin;
create function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin if ok is not true then raise exception 'FAIL: %', label; end if; raise notice 'PASS: %', label; end $$;
create function pg_temp.h(t text) returns text language sql as $$ select encode(sha256(t::bytea),'hex') $$;
create function pg_temp.logs(e uuid) returns text language sql as $$
  select coalesce(string_agg(status, ',' order by started_at, ended_at nulls last),'') from public.activity_logs where employee_id=e $$;

insert into auth.users values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');
insert into public.app_admins values ('00000000-0000-0000-0000-00000000000a');

do $$
declare
  admin uuid := '00000000-0000-0000-0000-00000000000a';
  other uuid := '00000000-0000-0000-0000-00000000000b';
  e1 uuid; e2 uuid; d1 uuid; d2 uuid; d3 uuid; r jsonb; n int; t timestamptz;
begin
  select id into e1 from employees where desk_number=1;
  select id into e2 from employees where desk_number=2;
  perform pg_temp.check((select count(*)=8 and bool_and(status='offline') from employee_status), 'seed: 8 employees offline');

  -- pairing
  perform pg_temp.check(create_pairing_code(other,e1,pg_temp.h('x'))->>'error'='FORBIDDEN', 'non-admin cannot create code');
  r := create_pairing_code(admin,e1,pg_temp.h('old'));
  r := create_pairing_code(admin,e1,pg_temp.h('c1'));
  perform pg_temp.check(redeem_pairing_code(pg_temp.h('old'),pg_temp.h('z'),null)->>'error'='INVALID_OR_EXPIRED_CODE', 'superseded code rejected');
  d1 := (redeem_pairing_code(pg_temp.h('c1'),pg_temp.h('t1'),'pc')->>'device_id')::uuid;
  perform pg_temp.check(d1 is not null, 'pairing issues device');
  perform pg_temp.check(redeem_pairing_code(pg_temp.h('c1'),pg_temp.h('t1b'),null)->>'error'='INVALID_OR_EXPIRED_CODE', 'reused code rejected');
  perform create_pairing_code(admin,e2,pg_temp.h('exp'));
  update pairing_codes set expires_at = now() - interval '1 second' where code_hash=pg_temp.h('exp');
  perform pg_temp.check(redeem_pairing_code(pg_temp.h('exp'),pg_temp.h('z'),null)->>'error'='INVALID_OR_EXPIRED_CODE', 'expired code rejected');
  perform create_pairing_code(admin,e2,pg_temp.h('c2'));
  d2 := (redeem_pairing_code(pg_temp.h('c2'),pg_temp.h('t2'),null)->>'device_id')::uuid;

  -- auth and validation
  perform pg_temp.check(record_heartbeat(pg_temp.h('bad'),d1,'idle',now())->>'error'='UNAUTHORIZED', 'unknown token rejected');
  perform pg_temp.check(record_heartbeat(pg_temp.h('t2'),d1,'idle',now())->>'error'='UNAUTHORIZED', 'token of B cannot report as device A');
  perform pg_temp.check(record_heartbeat(pg_temp.h('t1'),d1,'offline',now())->>'error'='INVALID_REQUEST', 'offline heartbeat rejected');
  perform pg_temp.check(record_heartbeat(pg_temp.h('t1'),d1,'idle',now()-interval '1 hour')->>'error'='CLOCK_SKEW', 'skewed clock rejected');

  -- transitions and dedup
  t := clock_timestamp();
  perform record_heartbeat(pg_temp.h('t1'),d1,'idle',t);
  perform record_heartbeat(pg_temp.h('t1'),d1,'idle',t + interval '1 ms');
  perform pg_temp.check(pg_temp.logs(e1)='idle', 'repeated heartbeats create one interval');
  perform record_heartbeat(pg_temp.h('t1'),d1,'working',t + interval '2 ms');
  r := record_heartbeat(pg_temp.h('t1'),d1,'working',t + interval '2 ms');
  perform pg_temp.check((r->>'applied')='false' and pg_temp.logs(e1)='idle,working', 'retry creates no duplicate');
  perform record_heartbeat(pg_temp.h('t1'),d1,'idle',t + interval '1 ms');
  perform pg_temp.check((select status='working' from employee_status where employee_id=e1), 'late older heartbeat ignored');
  perform pg_temp.check((select current_session_started_at < status_since from employee_status where employee_id=e1), 'session start survives idle->working');
  perform pg_temp.check((select status='offline' from employee_status where employee_id=e2), 'employees are isolated');

  -- presence
  perform record_no_eligible_tab(pg_temp.h('t1'),d1,t + interval '3 ms');
  perform pg_temp.check(pg_temp.logs(e1)='idle,working,offline', 'no-tab event goes offline');
  perform pg_temp.check((select current_session_started_at is null from employee_status where employee_id=e1), 'offline clears session');
  perform record_heartbeat(pg_temp.h('t1'),d1,'working',t + interval '2500 microseconds');
  perform pg_temp.check((select status='offline' from employee_status where employee_id=e1), 'delayed heartbeat cannot undo no-tab');

  -- stale expiry
  perform record_heartbeat(pg_temp.h('t2'),d2,'working',clock_timestamp());
  perform pg_temp.check(expire_stale_devices()=0, 'fresh device not expired');
  update employee_status set last_seen=now()-interval '5 min', status_since=now()-interval '10 min' where employee_id=e2;
  update activity_logs set started_at=now()-interval '10 min' where employee_id=e2 and ended_at is null;
  perform pg_temp.check(expire_stale_devices()=1, 'stale device expired');
  perform pg_temp.check(expire_stale_devices()=0, 'expiry is idempotent');
  perform pg_temp.check((select duration_seconds=360 from activity_logs where employee_id=e2 and status='working'), 'interval ends at last_seen + 60s');
  perform record_heartbeat(pg_temp.h('t2'),d2,'idle',clock_timestamp());
  perform pg_temp.check((select status='idle' from employee_status where employee_id=e2), 'reconnect resumes');

  -- stale gap with cron missed
  update employee_status set last_seen=now()-interval '2 min' where employee_id=e2;
  select count(*) into n from activity_logs where employee_id=e2;
  perform record_heartbeat(pg_temp.h('t2'),d2,'idle',clock_timestamp());
  perform pg_temp.check((select count(*)=n+2 from activity_logs where employee_id=e2), 'missed cron: heartbeat records the offline gap');

  -- revoke and re-pair
  perform pg_temp.check(revoke_device(d2,other,null)->>'error'='FORBIDDEN', 'non-admin cannot revoke');
  perform pg_temp.check(revoke_device(d2,null,pg_temp.h('t1'))->>'error'='UNAUTHORIZED', 'device cannot revoke another');
  perform pg_temp.check((revoke_device(d2,admin,null)->>'ok')::boolean, 'admin revokes');
  perform pg_temp.check((revoke_device(d2,admin,null)->>'ok')::boolean, 'revoke is idempotent');
  perform pg_temp.check(record_heartbeat(pg_temp.h('t2'),d2,'idle',clock_timestamp())->>'error'='DEVICE_REVOKED', 'revoked token rejected');
  perform pg_temp.check((select status='offline' from employee_status where employee_id=e2), 'revoke goes offline');
  perform create_pairing_code(admin,e1,pg_temp.h('c3'));
  d3 := (redeem_pairing_code(pg_temp.h('c3'),pg_temp.h('t3'),null)->>'device_id')::uuid;
  perform pg_temp.check((select count(*)=1 from extension_devices where employee_id=e1 and is_active), 'one active device per employee');
  perform pg_temp.check(record_heartbeat(pg_temp.h('t1'),d1,'idle',clock_timestamp())->>'error'='DEVICE_REVOKED', 'replaced device rejected');

  update employees set is_active=false where id=e1;
  perform pg_temp.check(record_heartbeat(pg_temp.h('t3'),d3,'idle',clock_timestamp())->>'error'='DEVICE_REVOKED', 'deactivated employee rejects device');
  perform pg_temp.check((select count(*)<=1 from activity_logs where employee_id=e1 and ended_at is null), 'at most one open interval');
end $$;

-- RLS and grants ------------------------------------------------------------
create function pg_temp.denied(q text) returns boolean language plpgsql as $$
begin execute q; return false; exception when insufficient_privilege then return true; end $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

set local role anon;
select pg_temp.check(pg_temp.denied('select * from public.employees'), 'anon cannot read employees');
select pg_temp.check(pg_temp.denied('select * from public.employee_status'), 'anon cannot read status');
select pg_temp.check(pg_temp.denied('select public.expire_stale_devices()'), 'anon cannot call rpc');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b"}';
select pg_temp.check((select count(*)=0 from public.employees), 'non-admin sees no employees');
select pg_temp.check((select count(*)=0 from public.activity_logs), 'non-admin sees no logs');
select pg_temp.check(pg_temp.denied($q$insert into public.employees(name,desk_number) values('x',1)$q$), 'non-admin cannot insert');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a"}';
select pg_temp.check((select count(*)=8 from public.employee_status), 'admin reads status');
select pg_temp.check((select count(*)>0 from (select id,is_active from public.extension_devices) x), 'admin reads devices');
select pg_temp.check(pg_temp.denied('select token_hash from public.extension_devices'), 'token_hash hidden from admin');
select pg_temp.check(pg_temp.denied('select * from public.pairing_codes'), 'pairing codes hidden');
select pg_temp.check(pg_temp.denied($q$update public.employee_status set status='working'$q$), 'admin cannot forge status');
select pg_temp.check(pg_temp.denied($q$insert into public.app_admins values('00000000-0000-0000-0000-00000000000b')$q$), 'cannot self-grant admin');
select pg_temp.check(pg_temp.denied($q$select public.revoke_device(gen_random_uuid())$q$), 'admin cannot call rpc directly');
update public.employees set name='Renamed' where desk_number=3;
select pg_temp.check((select name='Renamed' from public.employees where desk_number=3), 'admin can rename');
rollback;
