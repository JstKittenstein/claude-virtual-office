-- Deny by default, then grant only what the dashboard needs.
create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.app_admins where user_id = (select auth.uid()))
$$;

alter table public.app_admins enable row level security;
alter table public.employees enable row level security;
alter table public.extension_devices enable row level security;
alter table public.employee_status enable row level security;
alter table public.activity_logs enable row level security;
alter table public.pairing_codes enable row level security;

revoke all on public.app_admins, public.employees, public.extension_devices,
  public.employee_status, public.activity_logs, public.pairing_codes
  from anon, authenticated;

grant usage on schema private to authenticated;
revoke execute on all functions in schema private from public;
grant execute on function private.is_admin() to authenticated;

grant select on public.employees, public.employee_status, public.activity_logs to authenticated;
grant insert (name, avatar, desk_number, is_active) on public.employees to authenticated;
grant update (name, avatar, desk_number, is_active) on public.employees to authenticated;
-- token_hash is deliberately not granted
grant select (id, employee_id, device_name, is_active, last_seen, created_at)
  on public.extension_devices to authenticated;

create policy admin_select on public.employees for select to authenticated
  using ((select private.is_admin()));
create policy admin_insert on public.employees for insert to authenticated
  with check ((select private.is_admin()));
create policy admin_update on public.employees for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy admin_select on public.employee_status for select to authenticated
  using ((select private.is_admin()));
create policy admin_select on public.activity_logs for select to authenticated
  using ((select private.is_admin()));
create policy admin_select on public.extension_devices for select to authenticated
  using ((select private.is_admin()));
-- app_admins and pairing_codes: no policies and no grants (server only).

-- RPCs are callable by Edge Functions only.
revoke execute on function
  public.expire_stale_devices(),
  public.record_heartbeat(text, uuid, text, timestamptz),
  public.record_no_eligible_tab(text, uuid, timestamptz),
  public.create_pairing_code(uuid, uuid, text),
  public.redeem_pairing_code(text, text, text),
  public.revoke_device(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function
  public.record_heartbeat(text, uuid, text, timestamptz),
  public.record_no_eligible_tab(text, uuid, timestamptz),
  public.create_pairing_code(uuid, uuid, text),
  public.redeem_pairing_code(text, text, text),
  public.revoke_device(uuid, uuid, text)
  to service_role;
