-- Mafia Royale Nakama identity mapping and account deletion saga.
-- Additive migration. Does not redefine any table or RPC from migrations
-- 001/002/003. Apply manually to the Stage project only, after review.
--
-- Tables:
--   nakama_identity_links        one row per Supabase user; reserves and pins
--                                the Nakama account identity. nakama_id is
--                                unique and immutable once set; NULL nakama_id
--                                means a reservation is pending, NOT that no
--                                account exists.
--   account_deletion_operations  durable saga state for account deletion; one
--                                active operation per user, retried with the
--                                same operation id.
--   nakama_auth_nonces           single-use nonce hashes for Nakama assertion
--                                and deletion-permit replay prevention.
--
-- RPCs (SECURITY DEFINER, search_path = '', service_role only):
--   identity_lock_id             shared per-user advisory lock id
--   identity_link_reserve        reserve mapping before a Nakama session exists
--   identity_link_complete       pin the Nakama id after session issuance
--   account_status_check         fail-closed allowed/blocked status
--   deletion_start               start or resume the deletion saga
--   deletion_stage_update        record saga progress (idempotent)
--   deletion_get                 read saga state for retry
--   consume_nakama_auth_nonce    atomic single-use nonce claim
--   get_login_identity           username -> auth identifier (login mapping)
--
-- Security:
--   RLS enabled on all three tables with no client policies; anon and
--   authenticated receive no grants. The saga-completion trigger on
--   auth.users finalizes the operation after the Auth user is deleted.

begin;

create table if not exists public.nakama_identity_links (
  supabase_user_id uuid primary key references auth.users(id) on delete cascade,
  nakama_id text unique,
  status text not null check (status in ('reserved', 'linked')),
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now()
);

create table if not exists public.account_deletion_operations (
  operation_id uuid primary key,
  supabase_user_id uuid not null references auth.users(id) on delete cascade,
  nakama_id text,
  status text not null
    check (status in ('pending', 'nakama_teardown', 'nakama_deleted', 'auth_deleted', 'completed', 'failed')),
  stage text not null default 'started',
  retry_count integer not null default 0,
  last_error_code text,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now()
);

create unique index if not exists account_deletion_operations_active_unique
  on public.account_deletion_operations(supabase_user_id)
  where status not in ('completed', 'failed');

create index if not exists account_deletion_operations_user_idx
  on public.account_deletion_operations(supabase_user_id);

create table if not exists public.nakama_auth_nonces (
  nonce_hash text primary key,
  purpose text not null default 'nakama_assertion',
  created_at timestamptz not null default pg_catalog.now(),
  expires_at timestamptz not null
);

create index if not exists nakama_auth_nonces_expiry_idx
  on public.nakama_auth_nonces(expires_at);

alter table public.nakama_identity_links enable row level security;
alter table public.account_deletion_operations enable row level security;
alter table public.nakama_auth_nonces enable row level security;

revoke all on table public.nakama_identity_links from public, anon, authenticated;
revoke all on table public.account_deletion_operations from public, anon, authenticated;
revoke all on table public.nakama_auth_nonces from public, anon, authenticated;

grant all on table public.nakama_identity_links to service_role;
grant all on table public.account_deletion_operations to service_role;
grant all on table public.nakama_auth_nonces to service_role;

-- Immutability: once a Nakama ID is linked it can never be replaced by a
-- different one, rows never change owner, and rows are never deleted except
-- through the owning Auth user cascade.
create or replace function public.nakama_identity_links_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'nakama_identity_links rows are immutable';
  end if;
  if new.supabase_user_id <> old.supabase_user_id then
    raise exception 'nakama_identity_links owner is immutable';
  end if;
  if old.nakama_id is not null and new.nakama_id is distinct from old.nakama_id then
    raise exception 'nakama_identity_links mapping is immutable';
  end if;
  return new;
end;
$$;

drop trigger if exists nakama_identity_links_guard_trigger on public.nakama_identity_links;
create trigger nakama_identity_links_guard_trigger
  before update or delete on public.nakama_identity_links
  for each row execute function public.nakama_identity_links_guard();

create or replace function public.identity_lock_id(p_supabase_user_id uuid)
returns bigint
language sql
set search_path = ''
as $$
  select pg_catalog.hashtextextended('identity:' || p_supabase_user_id::text, 0);
$$;

create or replace function public.identity_link_reserve(
  p_supabase_user_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link public.nakama_identity_links%rowtype;
begin
  perform pg_catalog.pg_advisory_xact_lock(public.identity_lock_id(p_supabase_user_id));

  if exists (
    select 1 from public.account_deletion_operations
    where supabase_user_id = p_supabase_user_id
      and status not in ('completed', 'failed')
  ) then
    return pg_catalog.jsonb_build_object('status', 'error', 'code', 'DELETION_IN_PROGRESS');
  end if;

  select * into v_link from public.nakama_identity_links
  where supabase_user_id = p_supabase_user_id for update;

  if found then
    if v_link.status = 'linked' then
      return pg_catalog.jsonb_build_object('status', 'linked', 'nakama_id', v_link.nakama_id);
    end if;
    return pg_catalog.jsonb_build_object('status', 'reserved');
  end if;

  insert into public.nakama_identity_links (supabase_user_id, status)
  values (p_supabase_user_id, 'reserved');

  return pg_catalog.jsonb_build_object('status', 'reserved');
end;
$$;

create or replace function public.identity_link_complete(
  p_supabase_user_id uuid,
  p_nakama_id text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link public.nakama_identity_links%rowtype;
begin
  if p_nakama_id is null or p_nakama_id = '' then
    return pg_catalog.jsonb_build_object('status', 'error', 'code', 'INVALID_NAKAMA_ID');
  end if;

  perform pg_catalog.pg_advisory_xact_lock(public.identity_lock_id(p_supabase_user_id));

  select * into v_link from public.nakama_identity_links
  where supabase_user_id = p_supabase_user_id for update;

  if not found then
    return pg_catalog.jsonb_build_object('status', 'error', 'code', 'IDENTITY_LINK_NOT_RESERVED');
  end if;

  if v_link.status = 'linked' then
    if v_link.nakama_id <> p_nakama_id then
      raise exception 'nakama_identity_links mapping is immutable';
    end if;
    return pg_catalog.jsonb_build_object('status', 'linked', 'nakama_id', v_link.nakama_id);
  end if;

  if exists (
    select 1 from public.nakama_identity_links
    where nakama_id = p_nakama_id and supabase_user_id <> p_supabase_user_id
  ) then
    return pg_catalog.jsonb_build_object('status', 'error', 'code', 'NAKAMA_ID_ALREADY_MAPPED');
  end if;

  update public.nakama_identity_links
  set nakama_id = p_nakama_id,
      status = 'linked',
      updated_at = pg_catalog.now()
  where supabase_user_id = p_supabase_user_id;

  return pg_catalog.jsonb_build_object('status', 'linked', 'nakama_id', p_nakama_id);
end;
$$;

-- Fail-closed status for the Nakama BeforeAuthenticate hook and the
-- nakama-session Edge Function. A missing mapping row is reported as unknown,
-- never as "no account".
create or replace function public.account_status_check(
  p_supabase_user_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link public.nakama_identity_links%rowtype;
begin
  if not exists (select 1 from auth.users where id = p_supabase_user_id) then
    return pg_catalog.jsonb_build_object('allowed', false, 'reason', 'AUTH_USER_NOT_FOUND');
  end if;

  if exists (
    select 1 from public.account_deletion_operations
    where supabase_user_id = p_supabase_user_id
      and status not in ('completed', 'failed')
  ) then
    return pg_catalog.jsonb_build_object('allowed', false, 'reason', 'DELETION_IN_PROGRESS');
  end if;

  select * into v_link from public.nakama_identity_links
  where supabase_user_id = p_supabase_user_id;

  if not found then
    return pg_catalog.jsonb_build_object('allowed', false, 'reason', 'IDENTITY_NOT_MAPPED');
  end if;

  return pg_catalog.jsonb_build_object(
    'allowed', true,
    'mapping_status', v_link.status,
    'nakama_id', v_link.nakama_id
  );
end;
$$;

create or replace function public.deletion_start(
  p_supabase_user_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_op public.account_deletion_operations%rowtype;
  v_link public.nakama_identity_links%rowtype;
begin
  perform pg_catalog.pg_advisory_xact_lock(public.identity_lock_id(p_supabase_user_id));

  select * into v_op from public.account_deletion_operations
  where supabase_user_id = p_supabase_user_id
    and status not in ('completed', 'failed')
  for update;

  if found then
    return pg_catalog.jsonb_build_object(
      'status', v_op.status, 'operation_id', v_op.operation_id, 'stage', v_op.stage
    );
  end if;

  select * into v_link from public.nakama_identity_links
  where supabase_user_id = p_supabase_user_id for update;

  -- A missing mapping is NOT proof that no Nakama account exists. Fail closed
  -- and require an inventory/backfill path before the saga may run.
  if not found then
    return pg_catalog.jsonb_build_object('status', 'error', 'code', 'IDENTITY_MAPPING_UNKNOWN');
  end if;

  if v_link.status = 'reserved' or v_link.nakama_id is null then
    return pg_catalog.jsonb_build_object('status', 'error', 'code', 'IDENTITY_MAPPING_PENDING');
  end if;

  insert into public.account_deletion_operations (
    operation_id, supabase_user_id, nakama_id, status, stage
  ) values (
    pg_catalog.gen_random_uuid(), p_supabase_user_id, v_link.nakama_id, 'pending', 'started'
  )
  returning * into v_op;

  return pg_catalog.jsonb_build_object(
    'status', v_op.status, 'operation_id', v_op.operation_id, 'stage', v_op.stage
  );
end;
$$;

create or replace function public.deletion_stage_update(
  p_operation_id uuid,
  p_supabase_user_id uuid,
  p_status text,
  p_stage text,
  p_error_code text default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_op public.account_deletion_operations%rowtype;
begin
  perform pg_catalog.pg_advisory_xact_lock(public.identity_lock_id(p_supabase_user_id));

  select * into v_op from public.account_deletion_operations
  where operation_id = p_operation_id
    and supabase_user_id = p_supabase_user_id
  for update;

  if not found then
    return pg_catalog.jsonb_build_object('status', 'error', 'code', 'DELETION_OPERATION_NOT_FOUND');
  end if;

  if v_op.status in ('completed', 'failed') then
    return pg_catalog.jsonb_build_object('status', v_op.status, 'operation_id', v_op.operation_id);
  end if;

  update public.account_deletion_operations
  set status = p_status,
      stage = p_stage,
      retry_count = retry_count + case when p_status = v_op.status then 1 else 0 end,
      last_error_code = p_error_code,
      updated_at = pg_catalog.now()
  where operation_id = p_operation_id;

  return pg_catalog.jsonb_build_object('status', p_status, 'operation_id', p_operation_id);
end;
$$;

create or replace function public.deletion_get(
  p_supabase_user_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_op public.account_deletion_operations%rowtype;
begin
  select * into v_op from public.account_deletion_operations
  where supabase_user_id = p_supabase_user_id
  order by created_at desc
  limit 1;

  if not found then
    return pg_catalog.jsonb_build_object('status', 'none');
  end if;

  return pg_catalog.jsonb_build_object(
    'status', v_op.status,
    'operation_id', v_op.operation_id,
    'stage', v_op.stage,
    'retry_count', v_op.retry_count,
    'last_error_code', v_op.last_error_code
  );
end;
$$;

-- Atomic single-use nonce claim for assertion and permit replay prevention.
create or replace function public.consume_nakama_auth_nonce(
  p_nonce_hash text
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted integer;
begin
  delete from public.nakama_auth_nonces where expires_at <= pg_catalog.now();

  with claimed as (
    delete from public.nakama_auth_nonces
    where nonce_hash = p_nonce_hash
    returning 1
  )
  select pg_catalog.count(*) into v_deleted from claimed;

  return v_deleted = 1;
end;
$$;

-- Server-side login mapping: username -> Auth identifier. Used only by the
-- username-sign-in Edge Function; never exposes anything to clients.
create or replace function public.get_login_identity(
  p_username text
) returns text
language sql
security definer
set search_path = ''
as $$
  select u.email
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.username = p_username
  limit 1;
$$;

-- Saga completion trigger: when the Supabase Auth user is deleted, the active
-- deletion operation is finalized.
create or replace function public.account_deletion_saga_complete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.account_deletion_operations
  set status = 'completed',
      stage = 'auth_deleted_confirmed',
      updated_at = pg_catalog.now()
  where supabase_user_id = old.id
    and status not in ('completed', 'failed');
  return old;
end;
$$;

drop trigger if exists account_deletion_saga_complete_trigger on auth.users;
create trigger account_deletion_saga_complete_trigger
  after delete on auth.users
  for each row execute function public.account_deletion_saga_complete();

revoke all on function public.nakama_identity_links_guard() from public, anon, authenticated;
revoke all on function public.identity_lock_id(uuid) from public, anon, authenticated;
revoke all on function public.identity_link_reserve(uuid) from public, anon, authenticated;
revoke all on function public.identity_link_complete(uuid, text) from public, anon, authenticated;
revoke all on function public.account_status_check(uuid) from public, anon, authenticated;
revoke all on function public.deletion_start(uuid) from public, anon, authenticated;
revoke all on function public.deletion_stage_update(uuid, uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.deletion_get(uuid) from public, anon, authenticated;
revoke all on function public.consume_nakama_auth_nonce(text) from public, anon, authenticated;
revoke all on function public.get_login_identity(text) from public, anon, authenticated;
revoke all on function public.account_deletion_saga_complete() from public, anon, authenticated;

grant execute on function public.identity_lock_id(uuid) to service_role;
grant execute on function public.identity_link_reserve(uuid) to service_role;
grant execute on function public.identity_link_complete(uuid, text) to service_role;
grant execute on function public.account_status_check(uuid) to service_role;
grant execute on function public.deletion_start(uuid) to service_role;
grant execute on function public.deletion_stage_update(uuid, uuid, text, text, text) to service_role;
grant execute on function public.deletion_get(uuid) to service_role;
grant execute on function public.consume_nakama_auth_nonce(text) to service_role;
grant execute on function public.get_login_identity(text) to service_role;

commit;
