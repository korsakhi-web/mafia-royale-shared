-- Mafia Royale registration recovery hardening v2.
-- Additive and Stage-only. Do not apply automatically.
begin;

alter table public.registration_attempts
  add column if not exists lease_token_hash text,
  add column if not exists lease_expires_at timestamptz,
  add column if not exists platform text,
  add column if not exists display_name text,
  add column if not exists avatar_character text,
  add column if not exists lease_generation bigint not null default 0,
  add column if not exists rate_limits_consumed boolean not null default false;

alter table public.registration_attempts
  drop constraint if exists registration_attempts_status_check;
alter table public.registration_attempts
  add constraint registration_attempts_status_check
  check (status in ('reserved', 'completed', 'failed'));

-- Existing reservations are immediately claimable after this migration.
update public.registration_attempts
set lease_expires_at = pg_catalog.now()
where status = 'reserved' and lease_expires_at is null;

create or replace function public.reserve_registration_with_challenge(
  p_challenge_id uuid,
  p_nonce_hash text,
  p_device_id_hash text,
  p_platform text,
  p_public_key text,
  p_idempotency_key_hash text,
  p_request_fingerprint text,
  p_username text,
  p_display_name text,
  p_avatar_character text,
  p_lease_token_hash text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_challenge public.device_registration_challenges%rowtype;
  v_attempt public.registration_attempts%rowtype;
  v_user_exists boolean;
  v_generation bigint;
begin
  select * into v_challenge
  from public.device_registration_challenges
  where id = p_challenge_id
  for update;

  if not found
     or v_challenge.consumed_at is not null
     or v_challenge.expires_at <= pg_catalog.now()
     or v_challenge.nonce_hash <> p_nonce_hash
     or v_challenge.device_id_hash <> p_device_id_hash
     or v_challenge.platform <> p_platform
     or v_challenge.public_key <> p_public_key then
    return pg_catalog.jsonb_build_object('status', 'error', 'code', 'INVALID_DEVICE_CHALLENGE');
  end if;

  update public.device_registration_challenges
  set consumed_at = pg_catalog.now()
  where id = p_challenge_id and consumed_at is null;

  -- The challenge is valid and single-use before recovery runs. Exclude the
  -- current idempotency key so its own expired lease can be reclaimed below.
  perform public.cleanup_stale_registration_attempts(p_idempotency_key_hash);
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('idempotency:' || p_idempotency_key_hash, 0)
  );

  select * into v_attempt
  from public.registration_attempts
  where idempotency_key_hash = p_idempotency_key_hash
  for update;

  if found then
    if v_attempt.request_fingerprint <> p_request_fingerprint then
      return pg_catalog.jsonb_build_object('status', 'error', 'code', 'IDEMPOTENCY_KEY_REUSED');
    end if;

    if v_attempt.status = 'completed' then
      select exists(select 1 from auth.users where id = v_attempt.auth_user_id)
        into v_user_exists;
      if not v_user_exists then
        return pg_catalog.jsonb_build_object('status', 'error', 'code', 'ACCOUNT_DELETED');
      end if;
      return pg_catalog.jsonb_build_object(
        'status', 'completed', 'user_id', v_attempt.auth_user_id
      );
    end if;

    if v_attempt.status = 'failed' then
      return pg_catalog.jsonb_build_object('status', 'error', 'code', 'REGISTRATION_ATTEMPT_FAILED');
    end if;

    if v_attempt.auth_user_id is not null
       and not exists (select 1 from auth.users where id = v_attempt.auth_user_id) then
      update public.registration_attempts
      set status = 'failed',
          device_id_hash = null,
          auth_user_id = null,
          lease_token_hash = null,
          lease_expires_at = null,
          updated_at = pg_catalog.now()
      where idempotency_key_hash = p_idempotency_key_hash;
      return pg_catalog.jsonb_build_object('status', 'error', 'code', 'ACCOUNT_DELETED');
    end if;

    if v_attempt.device_id_hash is not null and v_attempt.device_id_hash <> p_device_id_hash then
      return pg_catalog.jsonb_build_object('status', 'error', 'code', 'REGISTRATION_RESERVATION_MISMATCH');
    end if;

    if v_attempt.auth_user_id is null
       and v_attempt.lease_expires_at is not null
       and v_attempt.lease_expires_at > pg_catalog.now() then
      return pg_catalog.jsonb_build_object(
        'status', 'in_progress',
        'retry_after_seconds', case when v_attempt.lease_expires_at <= pg_catalog.now() then 1
          else pg_catalog.ceil(extract(epoch from (v_attempt.lease_expires_at - pg_catalog.now())))::integer end
      );
    end if;

    update public.registration_attempts
    set lease_token_hash = p_lease_token_hash,
        lease_generation = lease_generation + 1,
        lease_expires_at = pg_catalog.now() + interval '10 minutes',
        updated_at = pg_catalog.now()
    where idempotency_key_hash = p_idempotency_key_hash
    returning lease_generation into v_generation;

    return pg_catalog.jsonb_build_object(
      'status', 'reserved',
      'user_id', v_attempt.auth_user_id,
      'lease_generation', v_generation,
      'rate_limits_consumed', v_attempt.rate_limits_consumed
    );
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('device:' || p_device_id_hash, 0)
  );
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('username:' || p_username, 0)
  );

  if exists (
    select 1 from public.registered_devices
    where device_id_hash = p_device_id_hash and registered_user_id is not null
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
    idempotency_key_hash,
    request_fingerprint,
    device_id_hash,
    username,
    status,
    platform,
    display_name,
    avatar_character,
    lease_token_hash,
    lease_expires_at,
    lease_generation,
    rate_limits_consumed
  ) values (
    p_idempotency_key_hash,
    p_request_fingerprint,
    p_device_id_hash,
    p_username,
    'reserved',
    p_platform,
    p_display_name,
    p_avatar_character,
    p_lease_token_hash,
    pg_catalog.now() + interval '10 minutes',
    1,
    false
  );

  return pg_catalog.jsonb_build_object(
    'status', 'reserved', 'lease_generation', 1, 'rate_limits_consumed', false
  );
end;
$$;

create or replace function public.claim_registration_rate_limits(
  p_idempotency_key_hash text,
  p_lease_token_hash text,
  p_lease_generation bigint,
  p_email_bucket_hash text,
  p_device_bucket_hash text,
  p_email_limit integer default 5,
  p_device_limit integer default 3,
  p_window_seconds integer default 3600
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempt public.registration_attempts%rowtype;
  v_email public.registration_rate_limits%rowtype;
  v_device public.registration_rate_limits%rowtype;
  v_email_found boolean;
  v_device_found boolean;
  v_email_count integer;
  v_device_count integer;
  v_now timestamptz := pg_catalog.now();
  v_first text;
  v_second text;
begin
  if p_email_limit < 1 or p_device_limit < 1 or p_window_seconds < 1
     or p_email_bucket_hash = p_device_bucket_hash then
    return false;
  end if;

  select * into v_attempt
  from public.registration_attempts
  where idempotency_key_hash = p_idempotency_key_hash
  for update;

  if not found
     or v_attempt.status <> 'reserved'
     or v_attempt.lease_token_hash is distinct from p_lease_token_hash
     or v_attempt.lease_generation <> p_lease_generation
     or v_attempt.lease_expires_at is null
     or v_attempt.lease_expires_at <= v_now then
    return false;
  end if;

  if v_attempt.rate_limits_consumed then
    return true;
  end if;

  v_first := case when p_email_bucket_hash < p_device_bucket_hash then p_email_bucket_hash else p_device_bucket_hash end;
  v_second := case when p_email_bucket_hash > p_device_bucket_hash then p_email_bucket_hash else p_device_bucket_hash end;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('rate:' || v_first, 0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('rate:' || v_second, 0));

  select * into v_email from public.registration_rate_limits
  where bucket_hash = p_email_bucket_hash for update;
  v_email_found := found;
  select * into v_device from public.registration_rate_limits
  where bucket_hash = p_device_bucket_hash for update;
  v_device_found := found;

  v_email_count := case
    when not v_email_found or v_now >= v_email.window_started_at + pg_catalog.make_interval(secs => p_window_seconds) then 0
    else v_email.attempt_count
  end;
  v_device_count := case
    when not v_device_found or v_now >= v_device.window_started_at + pg_catalog.make_interval(secs => p_window_seconds) then 0
    else v_device.attempt_count
  end;

  -- Neither bucket is incremented unless both checks pass.
  if v_email_count >= p_email_limit or v_device_count >= p_device_limit then
    return false;
  end if;

  insert into public.registration_rate_limits(bucket_hash, window_started_at, attempt_count, updated_at)
  values (p_email_bucket_hash, v_now, 1, v_now)
  on conflict (bucket_hash) do update
  set window_started_at = case
        when v_now >= public.registration_rate_limits.window_started_at + pg_catalog.make_interval(secs => p_window_seconds)
        then v_now else public.registration_rate_limits.window_started_at end,
      attempt_count = case
        when v_now >= public.registration_rate_limits.window_started_at + pg_catalog.make_interval(secs => p_window_seconds)
        then 1 else public.registration_rate_limits.attempt_count + 1 end,
      updated_at = v_now;

  insert into public.registration_rate_limits(bucket_hash, window_started_at, attempt_count, updated_at)
  values (p_device_bucket_hash, v_now, 1, v_now)
  on conflict (bucket_hash) do update
  set window_started_at = case
        when v_now >= public.registration_rate_limits.window_started_at + pg_catalog.make_interval(secs => p_window_seconds)
        then v_now else public.registration_rate_limits.window_started_at end,
      attempt_count = case
        when v_now >= public.registration_rate_limits.window_started_at + pg_catalog.make_interval(secs => p_window_seconds)
        then 1 else public.registration_rate_limits.attempt_count + 1 end,
      updated_at = v_now;

  update public.registration_attempts
  set rate_limits_consumed = true, updated_at = v_now
  where idempotency_key_hash = p_idempotency_key_hash;
  return true;
end;
$$;

create or replace function public.set_registration_auth_user(
  p_idempotency_key_hash text,
  p_auth_user_id uuid,
  p_lease_token_hash text,
  p_lease_generation bigint
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempt public.registration_attempts%rowtype;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('idempotency:' || p_idempotency_key_hash, 0)
  );
  select * into v_attempt from public.registration_attempts
  where idempotency_key_hash = p_idempotency_key_hash for update;

  if not found or v_attempt.status <> 'reserved'
     or v_attempt.lease_token_hash is distinct from p_lease_token_hash
     or v_attempt.lease_generation <> p_lease_generation
     or v_attempt.lease_expires_at is null
     or v_attempt.lease_expires_at <= pg_catalog.now() then
    return pg_catalog.jsonb_build_object('status', 'error', 'code', 'REGISTRATION_LEASE_LOST');
  end if;

  if not exists (
    select 1 from auth.users
    where id = p_auth_user_id
      and raw_user_meta_data ->> 'registration_idempotency_hash' = p_idempotency_key_hash
      and raw_user_meta_data ->> 'username' = v_attempt.username
      and raw_user_meta_data ->> 'display_name' = v_attempt.display_name
      and raw_user_meta_data ->> 'avatar_character' = v_attempt.avatar_character
  ) then
    return pg_catalog.jsonb_build_object('status', 'error', 'code', 'AUTH_USER_MISMATCH');
  end if;

  if v_attempt.auth_user_id is not null and v_attempt.auth_user_id <> p_auth_user_id then
    return pg_catalog.jsonb_build_object('status', 'error', 'code', 'AUTH_USER_MISMATCH');
  end if;

  update public.registration_attempts
  set auth_user_id = p_auth_user_id, updated_at = pg_catalog.now()
  where idempotency_key_hash = p_idempotency_key_hash;

  return pg_catalog.jsonb_build_object('status', 'attached', 'user_id', p_auth_user_id);
end;
$$;

create or replace function public.complete_registration(
  p_idempotency_key_hash text,
  p_auth_user_id uuid,
  p_device_id_hash text,
  p_username text,
  p_display_name text,
  p_avatar_character text,
  p_platform text,
  p_lease_token_hash text,
  p_lease_generation bigint
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempt public.registration_attempts%rowtype;
  v_rows integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('idempotency:' || p_idempotency_key_hash, 0)
  );
  select * into v_attempt from public.registration_attempts
  where idempotency_key_hash = p_idempotency_key_hash for update;

  if not found then
    return pg_catalog.jsonb_build_object('status', 'error', 'code', 'REGISTRATION_RESERVATION_NOT_FOUND');
  end if;
  if v_attempt.status = 'completed' then
    return pg_catalog.jsonb_build_object('status', 'completed', 'user_id', v_attempt.auth_user_id);
  end if;
  if v_attempt.status <> 'reserved'
     or v_attempt.lease_token_hash is distinct from p_lease_token_hash
     or v_attempt.lease_generation <> p_lease_generation
     or v_attempt.lease_expires_at is null
     or v_attempt.lease_expires_at <= pg_catalog.now() then
    return pg_catalog.jsonb_build_object('status', 'error', 'code', 'REGISTRATION_LEASE_LOST');
  end if;
  if not v_attempt.rate_limits_consumed then
    return pg_catalog.jsonb_build_object('status', 'error', 'code', 'RATE_LIMIT_NOT_CONSUMED');
  end if;
  if v_attempt.auth_user_id is distinct from p_auth_user_id
     or v_attempt.device_id_hash is distinct from p_device_id_hash
     or v_attempt.username <> p_username
     or (v_attempt.platform is not null and v_attempt.platform <> p_platform)
     or (v_attempt.display_name is not null and v_attempt.display_name <> p_display_name)
     or (v_attempt.avatar_character is not null and v_attempt.avatar_character <> p_avatar_character) then
    return pg_catalog.jsonb_build_object('status', 'error', 'code', 'REGISTRATION_RESERVATION_MISMATCH');
  end if;
  if not exists (
    select 1 from auth.users
    where id = p_auth_user_id
      and raw_user_meta_data ->> 'registration_idempotency_hash' = p_idempotency_key_hash
      and raw_user_meta_data ->> 'username' = v_attempt.username
      and raw_user_meta_data ->> 'display_name' = v_attempt.display_name
      and raw_user_meta_data ->> 'avatar_character' = v_attempt.avatar_character
  ) then
    return pg_catalog.jsonb_build_object('status', 'error', 'code', 'AUTH_USER_MISMATCH');
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('device:' || p_device_id_hash, 0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('username:' || p_username, 0));

  insert into public.profiles(id, username, display_name, avatar_character)
  values (p_auth_user_id, p_username, p_display_name, p_avatar_character);

  insert into public.registered_devices(device_id_hash, registered_user_id, platform, registered_at)
  values (p_device_id_hash, p_auth_user_id, p_platform, pg_catalog.now())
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
      device_id_hash = null,
      lease_token_hash = null,
      lease_expires_at = null,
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
      select case
        when status = 'completed' and not exists (select 1 from auth.users where id = auth_user_id)
          then pg_catalog.jsonb_build_object('status', 'account_deleted', 'user_id', auth_user_id)
        else pg_catalog.jsonb_build_object(
          'status', status,
          'user_id', auth_user_id,
          'lease_generation', lease_generation,
          'lease_expires_at', lease_expires_at,
          'rate_limits_consumed', rate_limits_consumed
        )
      end
      from public.registration_attempts
      where idempotency_key_hash = p_idempotency_key_hash
    ),
    pg_catalog.jsonb_build_object('status', 'not_found')
  );
$$;

create or replace function public.find_registration_auth_user(
  p_idempotency_key_hash text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_count integer;
begin
  select pg_catalog.count(*), (pg_catalog.min(id::text))::uuid
  into v_count, v_user_id
  from auth.users
  where raw_user_meta_data ->> 'registration_idempotency_hash' = p_idempotency_key_hash;
  if v_count > 1 then
    raise exception 'multiple auth users share a registration idempotency marker';
  end if;
  return v_user_id;
end;
$$;

create or replace function public.cancel_registration_attempt(
  p_idempotency_key_hash text,
  p_lease_token_hash text,
  p_lease_generation bigint
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempt public.registration_attempts%rowtype;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('idempotency:' || p_idempotency_key_hash, 0)
  );
  select * into v_attempt from public.registration_attempts
  where idempotency_key_hash = p_idempotency_key_hash for update;
  if not found or v_attempt.status <> 'reserved'
     or v_attempt.lease_token_hash is distinct from p_lease_token_hash
     or v_attempt.lease_generation <> p_lease_generation
     or v_attempt.lease_expires_at is null
     or v_attempt.lease_expires_at <= pg_catalog.now()
     or v_attempt.auth_user_id is not null then
    return pg_catalog.jsonb_build_object('status', 'not_cancelled');
  end if;
  if exists (
    select 1 from auth.users
    where raw_user_meta_data ->> 'registration_idempotency_hash' = p_idempotency_key_hash
  ) then
    return pg_catalog.jsonb_build_object('status', 'not_cancelled');
  end if;

  update public.registration_attempts
  set status = 'failed',
      device_id_hash = null,
      lease_token_hash = null,
      lease_expires_at = null,
      updated_at = pg_catalog.now()
  where idempotency_key_hash = p_idempotency_key_hash;
  return pg_catalog.jsonb_build_object('status', 'failed');
end;
$$;

create index if not exists registration_attempts_expired_lease_idx
  on public.registration_attempts(lease_expires_at, idempotency_key_hash)
  where status = 'reserved';

create or replace function public.cleanup_stale_registration_attempts(
  p_exclude_idempotency_key_hash text default null
) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text;
  v_attempt public.registration_attempts%rowtype;
  v_user_id uuid;
  v_user_count integer;
  v_user_meta jsonb;
  v_rows integer;
  v_cleaned integer := 0;
begin
  -- A bounded, deterministic sweep. Acquire the idempotency advisory lock
  -- before the row lock, matching the registration RPC lock order.
  for v_key in
    select idempotency_key_hash
    from public.registration_attempts
    where status = 'reserved'
      and lease_expires_at is not null
      and lease_expires_at <= pg_catalog.now()
      and (p_exclude_idempotency_key_hash is null
        or idempotency_key_hash <> p_exclude_idempotency_key_hash)
    order by idempotency_key_hash
    limit 100
  loop
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended('idempotency:' || v_key, 0)
    );
    select * into v_attempt
    from public.registration_attempts
    where idempotency_key_hash = v_key
    for update;

    if not found or v_attempt.status <> 'reserved'
       or v_attempt.lease_expires_at is null
       or v_attempt.lease_expires_at > pg_catalog.now() then
      continue;
    end if;

    if v_attempt.auth_user_id is not null then
      select count(*), (pg_catalog.min(id::text))::uuid
      into v_user_count, v_user_id
      from auth.users where id = v_attempt.auth_user_id;
    else
      select count(*), (pg_catalog.min(id::text))::uuid
      into v_user_count, v_user_id
      from auth.users where raw_user_meta_data ->> 'registration_idempotency_hash' = v_key;
    end if;

    if v_user_count > 1 then
      raise exception 'multiple Auth users share one registration idempotency marker';
    end if;

    if v_user_count = 0 then
      -- No Auth user was created. Release the stale reservation but preserve
      -- its idempotency tombstone so a delayed retry cannot resurrect it.
      update public.registration_attempts
      set status = 'failed',
          device_id_hash = null,
          lease_token_hash = null,
          lease_expires_at = null,
          updated_at = pg_catalog.now()
      where idempotency_key_hash = v_key;
      v_cleaned := v_cleaned + 1;
      continue;
    end if;

    -- An Auth user exists but the Edge Function died before attaching or
    -- completing it. Recover the original profile/device transaction here.
    select raw_user_meta_data into v_user_meta
    from auth.users where id = v_user_id;
    if v_attempt.device_id_hash is null
       or v_attempt.platform is null
       or v_attempt.platform not in ('android', 'ios')
       or v_attempt.display_name is null
       or v_attempt.avatar_character is null
       or v_user_meta ->> 'registration_idempotency_hash' is distinct from v_key
       or v_user_meta ->> 'username' is distinct from v_attempt.username
       or v_user_meta ->> 'display_name' is distinct from v_attempt.display_name
       or v_user_meta ->> 'avatar_character' is distinct from v_attempt.avatar_character then
      -- Preserve the reservation for explicit same-key reconciliation. Do
      -- not delete or detach an Auth account with an uncertain profile state.
      continue;
    end if;

    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended('device:' || v_attempt.device_id_hash, 0)
    );
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended('username:' || v_attempt.username, 0)
    );

    if exists (
      select 1 from public.profiles
      where username = v_attempt.username and id <> v_user_id
    ) then
      continue;
    end if;
    if exists (
      select 1 from public.registered_devices
      where device_id_hash = v_attempt.device_id_hash
        and registered_user_id is not null
        and registered_user_id <> v_user_id
    ) then
      continue;
    end if;

    if exists (select 1 from public.profiles where id = v_user_id) then
      if exists (
        select 1 from public.profiles
        where id = v_user_id
          and (username <> v_attempt.username
            or display_name <> v_attempt.display_name
            or avatar_character <> v_attempt.avatar_character)
      ) then
        continue;
      end if;
    else
      insert into public.profiles(id, username, display_name, avatar_character)
      values (v_user_id, v_attempt.username, v_attempt.display_name, v_attempt.avatar_character);
    end if;

    insert into public.registered_devices(device_id_hash, registered_user_id, platform, registered_at)
    values (v_attempt.device_id_hash, v_user_id, v_attempt.platform, pg_catalog.now())
    on conflict (device_id_hash) do update
      set registered_user_id = excluded.registered_user_id,
          platform = excluded.platform,
          registered_at = pg_catalog.now()
      where public.registered_devices.registered_user_id is null;

    get diagnostics v_rows = row_count;
    if v_rows = 0 and not exists (
      select 1 from public.registered_devices
      where device_id_hash = v_attempt.device_id_hash
        and registered_user_id = v_user_id
    ) then
      continue;
    end if;

    update public.registration_attempts
    set status = 'completed',
        auth_user_id = v_user_id,
        device_id_hash = null,
        lease_token_hash = null,
        lease_expires_at = null,
        updated_at = pg_catalog.now()
    where idempotency_key_hash = v_key;
    v_cleaned := v_cleaned + 1;
  end loop;

  return v_cleaned;
end;
$$;

-- Legacy overloads from migrations 001/002 are retained for source rollback,
-- but the service role may no longer call the unleased registration path.
revoke all on function public.reserve_registration(text, text, text, text) from public, anon, authenticated, service_role;
revoke all on function public.reserve_registration_with_challenge(uuid, text, text, text, text, text, text, text) from public, anon, authenticated, service_role;
revoke all on function public.set_registration_auth_user(text, uuid) from public, anon, authenticated, service_role;
revoke all on function public.complete_registration(text, uuid, text, text, text, text, text) from public, anon, authenticated, service_role;
revoke all on function public.cancel_registration_attempt(text) from public, anon, authenticated, service_role;

-- The updated Edge Function must call only the lease-protected overloads below.
revoke all on function public.reserve_registration_with_challenge(uuid, text, text, text, text, text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.claim_registration_rate_limits(text, text, bigint, text, text, integer, integer, integer) from public, anon, authenticated;
revoke all on function public.cleanup_stale_registration_attempts(text) from public, anon, authenticated, service_role;
revoke all on function public.set_registration_auth_user(text, uuid, text, bigint) from public, anon, authenticated;
revoke all on function public.complete_registration(text, uuid, text, text, text, text, text, text, bigint) from public, anon, authenticated;
revoke all on function public.get_registration_attempt(text) from public, anon, authenticated;
revoke all on function public.find_registration_auth_user(text) from public, anon, authenticated;
revoke all on function public.cancel_registration_attempt(text, text, bigint) from public, anon, authenticated;

grant execute on function public.reserve_registration_with_challenge(uuid, text, text, text, text, text, text, text, text, text, text) to service_role;
grant execute on function public.claim_registration_rate_limits(text, text, bigint, text, text, integer, integer, integer) to service_role;
grant execute on function public.set_registration_auth_user(text, uuid, text, bigint) to service_role;
grant execute on function public.complete_registration(text, uuid, text, text, text, text, text, text, bigint) to service_role;
grant execute on function public.get_registration_attempt(text) to service_role;
grant execute on function public.find_registration_auth_user(text) to service_role;
grant execute on function public.cancel_registration_attempt(text, text, bigint) to service_role;

commit;
