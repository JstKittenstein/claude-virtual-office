-- Status lifecycle. Lock rule: every path that changes status, devices or codes
-- first locks the employee's employee_status row (FOR UPDATE).

create function private.offline_timeout() returns interval
language sql immutable set search_path = '' as $$ select interval '60 seconds' $$;

create function private.transition(p_employee uuid, p_status text, p_at timestamptz)
returns void language plpgsql set search_path = '' as $$
declare
  s public.employee_status;
  v_at timestamptz;
begin
  select * into s from public.employee_status where employee_id = p_employee for update;
  if not found or s.status = p_status then return; end if;

  -- never let a new interval start before the previous one did
  v_at := greatest(p_at, coalesce(s.status_since, p_at));

  update public.activity_logs
     set ended_at = v_at,
         duration_seconds = floor(extract(epoch from v_at - started_at))::int
   where employee_id = p_employee and ended_at is null;

  insert into public.activity_logs (employee_id, status, started_at)
  values (p_employee, p_status, v_at);

  update public.employee_status
     set status = p_status,
         status_since = v_at,
         current_session_started_at = case
           when p_status = 'offline' then null
           when s.status = 'offline' then v_at
           else s.current_session_started_at end,
         updated_at = clock_timestamp()
   where employee_id = p_employee;
end $$;

-- Close a stale session at the moment it became stale, even if cron was late.
create function private.expire_if_stale(p_employee uuid, p_now timestamptz)
returns boolean language plpgsql set search_path = '' as $$
declare s public.employee_status;
begin
  select * into s from public.employee_status where employee_id = p_employee for update;
  if s.status <> 'offline' and s.last_seen <= p_now - private.offline_timeout() then
    perform private.transition(p_employee, 'offline', s.last_seen + private.offline_timeout());
    return true;
  end if;
  return false;
end $$;

create function public.expire_stale_devices() returns integer
language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0;
begin
  for r in
    select employee_id from public.employee_status
     where status <> 'offline' and last_seen <= clock_timestamp() - private.offline_timeout()
     for update skip locked
  loop
    if private.expire_if_stale(r.employee_id, clock_timestamp()) then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- p_status 'offline' is used only by the presence (no eligible tab) event.
create function private.apply_report(
  p_token_hash text, p_device_id uuid, p_status text, p_detected_at timestamptz)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_employee uuid;
  d public.extension_devices;
  v_now timestamptz;
begin
  select employee_id into v_employee from public.extension_devices
   where id = p_device_id and token_hash = p_token_hash;
  if not found then return jsonb_build_object('error', 'UNAUTHORIZED'); end if;

  perform 1 from public.employee_status where employee_id = v_employee for update;

  -- re-read under the lock: a concurrent revoke may have just committed
  select * into d from public.extension_devices where id = p_device_id;
  if not d.is_active or not exists (
       select 1 from public.employees where id = v_employee and is_active)
  then return jsonb_build_object('error', 'DEVICE_REVOKED'); end if;

  v_now := clock_timestamp();
  if abs(extract(epoch from v_now - p_detected_at)) > 300 then
    return jsonb_build_object('error', 'CLOCK_SKEW');
  end if;

  -- retry or late delivery: acknowledge and change nothing.
  -- A jump back of more than 60 s is treated as a client clock correction.
  if d.last_detected_at is not null
     and p_detected_at <= d.last_detected_at
     and d.last_detected_at - p_detected_at <= interval '60 seconds'
  then return jsonb_build_object('ok', true, 'applied', false); end if;

  perform private.expire_if_stale(v_employee, v_now);

  update public.extension_devices
     set last_seen = v_now, last_detected_at = p_detected_at where id = p_device_id;
  update public.employee_status
     set last_seen = v_now, updated_at = v_now where employee_id = v_employee;
  perform private.transition(v_employee, p_status, v_now);

  return jsonb_build_object('ok', true, 'applied', true);
end $$;

create function public.record_heartbeat(
  p_token_hash text, p_device_id uuid, p_status text, p_detected_at timestamptz)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if p_status is null or p_status not in ('working','idle') then
    return jsonb_build_object('error', 'INVALID_REQUEST');
  end if;
  return private.apply_report(p_token_hash, p_device_id, p_status, p_detected_at);
end $$;

create function public.record_no_eligible_tab(
  p_token_hash text, p_device_id uuid, p_detected_at timestamptz)
returns jsonb language sql security definer set search_path = '' as $$
  select private.apply_report(p_token_hash, p_device_id, 'offline', p_detected_at)
$$;

create function public.create_pairing_code(
  p_admin_id uuid, p_employee_id uuid, p_code_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_expires timestamptz;
begin
  if not exists (select 1 from public.app_admins where user_id = p_admin_id) then
    return jsonb_build_object('error', 'FORBIDDEN');
  end if;
  perform 1 from public.employee_status where employee_id = p_employee_id for update;
  if not exists (select 1 from public.employees where id = p_employee_id and is_active) then
    return jsonb_build_object('error', 'EMPLOYEE_NOT_FOUND');
  end if;
  update public.pairing_codes set invalidated_at = clock_timestamp()
   where employee_id = p_employee_id and used_at is null and invalidated_at is null;
  v_expires := clock_timestamp() + interval '10 minutes';
  insert into public.pairing_codes (employee_id, code_hash, expires_at)
  values (p_employee_id, p_code_hash, v_expires);
  return jsonb_build_object('ok', true, 'expires_at', v_expires);
end $$;

create function public.redeem_pairing_code(
  p_code_hash text, p_token_hash text, p_device_name text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c public.pairing_codes;
  e public.employees;
  v_employee uuid;
  v_device uuid;
begin
  select employee_id into v_employee from public.pairing_codes where code_hash = p_code_hash;
  if not found then return jsonb_build_object('error', 'INVALID_OR_EXPIRED_CODE'); end if;

  perform 1 from public.employee_status where employee_id = v_employee for update;
  select * into c from public.pairing_codes where code_hash = p_code_hash for update;
  select * into e from public.employees where id = v_employee;

  if c.used_at is not null or c.invalidated_at is not null
     or c.expires_at <= clock_timestamp() or not e.is_active
  then return jsonb_build_object('error', 'INVALID_OR_EXPIRED_CODE'); end if;

  update public.pairing_codes set used_at = clock_timestamp() where id = c.id;
  update public.extension_devices set is_active = false, revoked_at = clock_timestamp()
   where employee_id = v_employee and is_active;
  perform private.transition(v_employee, 'offline', clock_timestamp());

  insert into public.extension_devices (employee_id, device_name, token_hash)
  values (v_employee, p_device_name, p_token_hash) returning id into v_device;

  return jsonb_build_object('ok', true, 'device_id', v_device,
    'employee', jsonb_build_object('id', e.id, 'name', e.name, 'desk_number', e.desk_number));
end $$;

-- Exactly one of p_admin_id (dashboard) or p_token_hash (extension self-disconnect).
create function public.revoke_device(
  p_device_id uuid, p_admin_id uuid default null, p_token_hash text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare d public.extension_devices;
begin
  if p_admin_id is not null then
    if not exists (select 1 from public.app_admins where user_id = p_admin_id) then
      return jsonb_build_object('error', 'FORBIDDEN');
    end if;
    select * into d from public.extension_devices where id = p_device_id;
    if not found then return jsonb_build_object('error', 'DEVICE_NOT_FOUND'); end if;
  else
    select * into d from public.extension_devices
     where id = p_device_id and token_hash = p_token_hash;
    if not found then return jsonb_build_object('error', 'UNAUTHORIZED'); end if;
  end if;

  perform 1 from public.employee_status where employee_id = d.employee_id for update;
  update public.extension_devices set is_active = false, revoked_at = clock_timestamp()
   where id = p_device_id and is_active;
  if found then
    perform private.expire_if_stale(d.employee_id, clock_timestamp());
    perform private.transition(d.employee_id, 'offline', clock_timestamp());
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Employee bookkeeping -------------------------------------------------------
create function private.on_employee_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.employee_status (employee_id) values (new.id);
  return new;
end $$;
create trigger employees_create_status after insert on public.employees
  for each row execute function private.on_employee_insert();

create function private.on_employee_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := now();
  if old.is_active and not new.is_active then
    perform 1 from public.employee_status where employee_id = new.id for update;
    update public.extension_devices set is_active = false, revoked_at = clock_timestamp()
     where employee_id = new.id and is_active;
    update public.pairing_codes set invalidated_at = clock_timestamp()
     where employee_id = new.id and used_at is null and invalidated_at is null;
    perform private.transition(new.id, 'offline', clock_timestamp());
  end if;
  return new;
end $$;
create trigger employees_before_update before update on public.employees
  for each row execute function private.on_employee_update();
