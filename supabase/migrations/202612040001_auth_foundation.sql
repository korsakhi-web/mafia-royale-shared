-- Mafia Royale Auth foundation
-- Apply once to the intended Supabase project after reviewing the SQL.
-- Service-role-only RPCs are used by the Edge Functions; Flutter never writes
-- device ownership, registration attempts, or referral codes directly.

begin;

create sequence if not exists public.referral_code_seq
  as bigint
  start with 1
  increment by 1
  no minvalue
  no maxvalue
  no cycle;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  display_name text not null,
  avatar_character text not null,
  referral_code bigint not null default pg_catalog.nextval('public.referral_code_seq'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[a-z0-9]{3,20}$'),
  constraint profiles_display_name_length check (char_length(btrim(display_name)) between 1 and 40),
  constraint profiles_avatar_character_check check (
    avatar_character in (
      'victor_black', 'victoria_rossi', 'don_carlo',
      'alexia_morgan', 'arthur_graves'
    )
  ),
  constraint profiles_username_unique unique (username),
  constraint profiles_referral_code_unique unique (referral_code)
);

alter sequence public.referral_code_seq owned by public.profiles.referral_code;

create table if not exists public.project_heartbeat (
  id smallint primary key check (id = 1),
  marker text not null check (marker = 'mafia-royale-keepalive')
);

insert into public.project_heartbeat (id, marker)
values (1, 'mafia-royale-keepalive')
on conflict (id) do nothing;

alter table public.project_heartbeat enable row level security;
revoke all on table public.project_heartbeat from public, authenticated, anon;
grant select on table public.project_heartbeat to anon, authenticated;
drop policy if exists project_heartbeat_public_read on public.project_heartbeat;
create policy project_heartbeat_public_read
  on public.project_heartbeat for select to anon, authenticated
  using (true);

create table if not exists public.registered_devices (
  device_id_hash text primary key,
  registered_user_id uuid references auth.users(id) on delete set null,
  platform text not null check (platform in ('android', 'ios', 'linux', 'macos', 'windows')),
  registered_at timestamptz not null default now()
);

create table if not exists public.registration_rate_limits (
  bucket_hash text primary key,
  window_started_at timestamptz not null,
  attempt_count integer not null check (attempt_count >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.registration_attempts (
  idempotency_key_hash text primary key,
  request_fingerprint text not null,
  device_id_hash text,
  username text not null,
  status text not null check (status in ('reserved', 'completed')),
  auth_user_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint registration_attempts_auth_user_unique unique (auth_user_id)
);

create unique index if not exists registration_attempts_reserved_device_unique
  on public.registration_attempts(device_id_hash)
  where status = 'reserved' and device_id_hash is not null;

create unique index if not exists registration_attempts_reserved_username_unique
  on public.registration_attempts(username)
  where status = 'reserved';

create index if not exists registered_devices_user_idx
  on public.registered_devices(registered_user_id);

alter table public.profiles enable row level security;
alter table public.registered_devices enable row level security;
alter table public.registration_attempts enable row level security;
alter table public.registration_rate_limits enable row level security;

revoke all on table public.profiles from anon, authenticated;
revoke all on table public.registered_devices from anon, authenticated;
revoke all on table public.registration_attempts from anon, authenticated;
revoke all on table public.registration_rate_limits from anon, authenticated;
revoke all on sequence public.referral_code_seq from anon, authenticated;

grant all on table public.profiles to service_role;
grant all on table public.registered_devices to service_role;
grant all on table public.registration_attempts to service_role;
grant all on table public.registration_rate_limits to service_role;
grant usage, select on sequence public.referral_code_seq to service_role;
grant select on table public.profiles to authenticated;
grant update (display_name, avatar_character) on table public.profiles to authenticated;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- No client policies or grants are created for registered_devices or
-- registration_attempts. Their rows are accessible only to privileged server
-- functions and database referential actions.

create or replace function public.reserve_registration(
  p_idempotency_key_hash text,
  p_request_fingerprint text,
  p_device_id_hash text,
  p_username text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempt public.registration_attempts%rowtype;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('idempotency:' || p_idempotency_key_hash, 0));

  select * into v_attempt
  from public.registration_attempts
  where idempotency_key_hash = p_idempotency_key_hash;

  if found then
    if v_attempt.request_fingerprint <> p_request_fingerprint then
      return pg_catalog.jsonb_build_object('status', 'error', 'code', 'IDEMPOTENCY_KEY_REUSED');
    end if;
    if v_attempt.status = 'completed' then
      return pg_catalog.jsonb_build_object(
        'status', 'completed',
        'user_id', v_attempt.auth_user_id
      );
    end if;
    return pg_catalog.jsonb_build_object('status', 'in_progress');
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('device:' || p_device_id_hash, 0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('username:' || p_username, 0));

  if exists (
    select 1 from public.registered_devices
    where device_id_hash = p_device_id_hash
      and registered_user_id is not null
  ) then
    return pg_catalog.jsonb_build_object('status', 'error', 'code', 'DEVICE_ALREADY_REGISTERED');
  end if;

  if exists (select 1 from public.profiles where username = p_username) then
    return pg_catalog.jsonb_build_object('status', 'error', 'code', 'USERNAME_ALREADY_EXISTS');
  end if;

  if exists (
    select 1 from public.registration_attempts
    where status = 'reserved'
      and (device_id_hash = p_device_id_hash or username = p_username)
  ) then
    return pg_catalog.jsonb_build_object('status', 'in_progress');
  end if;

  insert into public.registration_attempts (
    idempotency_key_hash, request_fingerprint, device_id_hash,
    username, status
  ) values (
    p_idempotency_key_hash, p_request_fingerprint, p_device_id_hash,
    p_username, 'reserved'
  );

  return pg_catalog.jsonb_build_object('status', 'reserved');
end;
$$;

create or replace function public.complete_registration(
  p_idempotency_key_hash text,
  p_auth_user_id uuid,
  p_device_id_hash text,
  p_username text,
  p_display_name text,
  p_avatar_character text,
  p_platform text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempt public.registration_attempts%rowtype;
  v_rows integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('idempotency:' || p_idempotency_key_hash, 0));
  select * into v_attempt
  from public.registration_attempts
  where idempotency_key_hash = p_idempotency_key_hash
  for update;

  if not found then
    return pg_catalog.jsonb_build_object('status', 'error', 'code', 'REGISTRATION_RESERVATION_NOT_FOUND');
  end if;

  if v_attempt.status = 'completed' then
    return pg_catalog.jsonb_build_object('status', 'completed', 'user_id', v_attempt.auth_user_id);
  end if;

  if v_attempt.device_id_hash <> p_device_id_hash
     or v_attempt.username <> p_username then
    return pg_catalog.jsonb_build_object('status', 'error', 'code', 'REGISTRATION_RESERVATION_MISMATCH');
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('device:' || p_device_id_hash, 0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('username:' || p_username, 0));

  insert into public.profiles (
    id, username, display_name, avatar_character
  ) values (
    p_auth_user_id, p_username, p_display_name, p_avatar_character
  );

  insert into public.registered_devices (
    device_id_hash, registered_user_id, platform, registered_at
  ) values (
    p_device_id_hash, p_auth_user_id, p_platform, pg_catalog.now()
  )
  on conflict (device_id_hash) do update
    set registered_user_id = excluded.registered_user_id,
        platform = excluded.platform,
        registered_at = pg_catalog.now()
    where public.registered_devices.registered_user_id is null;

  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'device ownership conflict';
  end if;

  update public.registration_attempts
  set status = 'completed',
      auth_user_id = p_auth_user_id,
      device_id_hash = null,
      updated_at = pg_catalog.now()
  where idempotency_key_hash = p_idempotency_key_hash;

  return pg_catalog.jsonb_build_object('status', 'completed', 'user_id', p_auth_user_id);
end;
$$;

create or replace function public.get_registration_attempt(
  p_idempotency_key_hash text
) returns jsonb
language sql
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select pg_catalog.jsonb_build_object('status', status, 'user_id', auth_user_id)
      from public.registration_attempts
      where idempotency_key_hash = p_idempotency_key_hash
    ),
    pg_catalog.jsonb_build_object('status', 'not_found')
  );
$$;

create or replace function public.consume_registration_rate_limit(
  p_bucket_hash text,
  p_limit integer,
  p_window_seconds integer
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.now();
  v_row public.registration_rate_limits%rowtype;
begin
  if p_limit < 1 or p_window_seconds < 1 then
    return false;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('rate:' || p_bucket_hash, 0));
  select * into v_row
  from public.registration_rate_limits
  where bucket_hash = p_bucket_hash
  for update;

  if not found or v_now >= v_row.window_started_at + pg_catalog.make_interval(secs => p_window_seconds) then
    insert into public.registration_rate_limits (
      bucket_hash, window_started_at, attempt_count, updated_at
    ) values (p_bucket_hash, v_now, 1, v_now)
    on conflict (bucket_hash) do update
      set window_started_at = excluded.window_started_at,
          attempt_count = 1,
          updated_at = excluded.updated_at;
    return true;
  end if;

  if v_row.attempt_count >= p_limit then
    return false;
  end if;

  update public.registration_rate_limits
  set attempt_count = attempt_count + 1,
      updated_at = v_now
  where bucket_hash = p_bucket_hash;
  return true;
end;
$$;

create or replace function public.cancel_registration_attempt(
  p_idempotency_key_hash text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.registration_attempts
  where idempotency_key_hash = p_idempotency_key_hash
    and status = 'reserved';
end;
$$;

revoke all on function public.reserve_registration(text, text, text, text) from public, anon, authenticated;
revoke all on function public.complete_registration(text, uuid, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.get_registration_attempt(text) from public, anon, authenticated;
revoke all on function public.cancel_registration_attempt(text) from public, anon, authenticated;
revoke all on function public.consume_registration_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.reserve_registration(text, text, text, text) to service_role;
grant execute on function public.complete_registration(text, uuid, text, text, text, text, text) to service_role;
grant execute on function public.get_registration_attempt(text) to service_role;
grant execute on function public.cancel_registration_attempt(text) to service_role;
grant execute on function public.consume_registration_rate_limit(text, integer, integer) to service_role;

commit;
