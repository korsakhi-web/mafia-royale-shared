-- Mafia Royale device proof protocol v1.
-- Additive migration. Review and apply manually to the Stage project only.
begin;

create table if not exists public.device_registration_challenges (
  id uuid primary key,
  nonce_hash text not null,
  device_id_hash text not null,
  platform text not null check (platform in ('android', 'ios')),
  public_key text not null,
  created_at timestamptz not null default pg_catalog.now(),
  expires_at timestamptz not null,
  consumed_at timestamptz
);

create index if not exists device_registration_challenges_expiry_idx
  on public.device_registration_challenges(expires_at);

alter table public.device_registration_challenges enable row level security;
revoke all on table public.device_registration_challenges from public, anon, authenticated;
grant all on table public.device_registration_challenges to service_role;

create or replace function public.reserve_registration_with_challenge(
  p_challenge_id uuid,
  p_nonce_hash text,
  p_device_id_hash text,
  p_platform text,
  p_public_key text,
  p_idempotency_key_hash text,
  p_request_fingerprint text,
  p_username text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_challenge public.device_registration_challenges%rowtype;
  v_result jsonb;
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

  v_result := public.reserve_registration(
    p_idempotency_key_hash,
    p_request_fingerprint,
    p_device_id_hash,
    p_username
  );
  return v_result;
end;
$$;

create or replace function public.set_registration_auth_user(
  p_idempotency_key_hash text,
  p_auth_user_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempt public.registration_attempts%rowtype;
begin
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

  if v_attempt.auth_user_id is not null and v_attempt.auth_user_id <> p_auth_user_id then
    return pg_catalog.jsonb_build_object('status', 'error', 'code', 'AUTH_USER_MISMATCH');
  end if;

  update public.registration_attempts
  set auth_user_id = p_auth_user_id,
      updated_at = pg_catalog.now()
  where idempotency_key_hash = p_idempotency_key_hash;

  return pg_catalog.jsonb_build_object('status', 'attached', 'user_id', p_auth_user_id);
end;
$$;

revoke all on function public.reserve_registration_with_challenge(uuid, text, text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.set_registration_auth_user(text, uuid) from public, anon, authenticated;
grant execute on function public.reserve_registration_with_challenge(uuid, text, text, text, text, text, text, text) to service_role;
grant execute on function public.set_registration_auth_user(text, uuid) to service_role;


create or replace function public.find_registration_auth_user(
  p_idempotency_key_hash text
) returns uuid
language sql
security definer
set search_path = ''
as $$
  select u.id
  from auth.users as u
  where u.raw_user_meta_data ->> 'registration_idempotency_hash' = p_idempotency_key_hash
  order by u.created_at desc
  limit 1;
$$;

revoke all on function public.find_registration_auth_user(text) from public, anon, authenticated;
grant execute on function public.find_registration_auth_user(text) to service_role;

commit;
