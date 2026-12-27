-- Core tables. All timestamps are UTC timestamptz.
create schema if not exists private;
revoke all on schema private from public;

create table public.app_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.employees (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  avatar text check (avatar is null or char_length(avatar) <= 200),
  desk_number smallint not null unique check (desk_number between 1 and 8),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.extension_devices (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  device_name text check (device_name is null or char_length(device_name) <= 80),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  is_active boolean not null default true,
  last_seen timestamptz,
  -- newest client detected_at accepted; guards retries and out-of-order delivery
  last_detected_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index extension_devices_one_active_per_employee
  on public.extension_devices (employee_id) where is_active;
create index extension_devices_employee_idx on public.extension_devices (employee_id);

create table public.employee_status (
  employee_id uuid primary key references public.employees(id) on delete cascade,
  status text not null default 'offline' check (status in ('working','idle','offline')),
  last_seen timestamptz,
  status_since timestamptz,
  current_session_started_at timestamptz,
  updated_at timestamptz not null default now()
);

create table public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  status text not null check (status in ('working','idle','offline')),
  started_at timestamptz not null,
  ended_at timestamptz,
  duration_seconds integer check (duration_seconds >= 0),
  created_at timestamptz not null default now(),
  check (ended_at is null or ended_at >= started_at),
  check ((ended_at is null) = (duration_seconds is null))
);
create unique index activity_logs_one_open_per_employee
  on public.activity_logs (employee_id) where ended_at is null;
create index activity_logs_employee_started_idx on public.activity_logs (employee_id, started_at desc);
create index activity_logs_started_idx on public.activity_logs (started_at desc);

create table public.pairing_codes (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  code_hash text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  used_at timestamptz,
  invalidated_at timestamptz,
  created_at timestamptz not null default now()
);
create index pairing_codes_employee_idx on public.pairing_codes (employee_id);
