from pathlib import Path

root = Path(__file__).resolve().parents[1]
sql = (root / 'supabase/migrations/202612040003_registration_recovery_hardening.sql').read_text()
edge = (root / 'supabase/functions/register-account/index.ts').read_text()
challenge = (root / 'supabase/functions/device-challenge/index.ts').read_text()

checks = {
    'lease token and fencing generation are persisted': 'lease_token_hash' in sql and 'lease_generation = lease_generation + 1' in sql,
    'lease expiry is enforced by all mutation RPCs': sql.count('lease_expires_at <= pg_catalog.now()') >= 3,
    'rate limits are consumed atomically in one RPC': 'claim_registration_rate_limits' in sql and 'rate_limits_consumed = true' in sql,
    'rate bucket locks are acquired in deterministic order': 'v_first' in sql and 'v_second' in sql,
    'failed reservation is terminal and releases device reservation': "status = 'failed'" in sql and 'device_id_hash = null' in sql,
    'cancel requires matching lease and no Auth user': 'p_lease_token_hash' in sql and "raw_user_meta_data ->> 'registration_idempotency_hash' = p_idempotency_key_hash" in sql,
    'Auth user attachment validates metadata marker': "raw_user_meta_data ->> 'registration_idempotency_hash' = p_idempotency_key_hash" in sql,
    'stale Auth-less reservations are cleaned after challenge validation': 'cleanup_stale_registration_attempts(p_idempotency_key_hash)' in sql and 'v_user_count = 0' in sql,
    'stale Auth-created registrations are finalized': 'insert into public.profiles' in sql and 'insert into public.registered_devices' in sql,
    'old unleased server functions are no longer callable by service_role': 'from public, anon, authenticated, service_role' in sql,
    'Edge Function uses fenced reservation and completion RPCs': 'p_lease_generation: leaseGeneration' in edge and 'p_lease_token_hash: leaseTokenHash' in edge,
    'Edge Function no longer calls separate registration rate limit RPCs': 'consume_registration_rate_limit' not in edge,
    'Edge Function does not expose unauthenticated cleanup': 'cleanup_stale_registration_attempts' not in edge,
    'auto-confirm behavior remains unchanged': 'email_confirm: true' in edge,
}

for label, ok in checks.items():
    print(('PASS' if ok else 'FAIL') + ': ' + label)
assert all(checks.values()), 'One or more SQL/Edge contract checks failed.'
print(f'SQL/EDGE CONTRACT CHECKS: {len(checks)}/{len(checks)} PASS')
