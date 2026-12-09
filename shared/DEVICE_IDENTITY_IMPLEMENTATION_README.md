# Mafia Royale Device Identity v2 Candidate

## Status

This is an isolated source candidate recovered from the Mafia Royale Library and hardened offline. It is **not applied to the user's working tree, Supabase, Stage, or Production**. It must not be treated as deployed or production-ready.

## Protocol retained from the recovered implementation

- Protocol label: `mafia-royale-device-registration-v1`
- Canonical signed payload: JSON array, fixed order:
  1. protocol label
  2. challenge UUID
  3. 32-byte nonce encoded as unpadded Base64URL
  4. device identifier
  5. platform
  6. 24-byte random idempotency key encoded as 48 lowercase hex characters
  7. normalized email
  8. normalized username
  9. trimmed display name
  10. avatar character identifier
- P-256 / secp256r1 public key: 65-byte X9.63 uncompressed point.
- ECDSA with SHA-256 signature: 64-byte IEEE P1363 `r || s`.
- Challenge expiry: 120 seconds; challenge is consumed transactionally with reservation.
- The server verifies the signature before accepting the registration reservation.

## Device identity

### Android

- Device identifier: `Settings.Secure.ANDROID_ID`.
- Signing key: P-256 in Android Keystore; private key is not returned to Dart.
- Android ID can change after factory reset and is scoped by Android user/signing-key context. Debug and market signing identities can differ.
- Keystore key material may be removed on uninstall. A reinstalled app can create a new key while retaining the same Android ID; login remains independent of registration restriction.

### iOS

- Device identifier: random UUID stored as a `ThisDeviceOnly` Keychain item. This replaces the older candidate's IDFV implementation and aligns with the later approved project decision.
- Signing key: P-256 in Secure Enclave when supported, with a non-exportable Keychain key fallback.
- Keychain persistence across uninstall is expected for this item class, but is not an absolute physical-device guarantee. A device reset or Keychain removal can change it.

Neither platform implementation is hardware attestation. A modified/rooted/jailbroken client may spoof a reported identifier or invoke its own signing path. The server enforces one registration per stable identifier it receives, not an immutable identity for physical hardware.

## Server changes

### Migration order

1. `202612040001_auth_foundation.sql`
2. `202612040002_device_identity_protocol.sql`
3. `202612040003_registration_recovery_hardening.sql`

Migration 003 assumes the first two migrations and their tables/functions exist. It adds lease/fencing state, combined rate-limit accounting, and stale-registration recovery.

### Lease and recovery hardening

- Each registration attempt receives a random lease token hash and monotonically increasing generation.
- Every state-changing registration RPC checks the lease token, generation, and expiry.
- Lease duration is ten minutes, intentionally longer than the usual Edge Function execution window. A retry with the same idempotency key can claim an expired lease.
- Auth user attachment checks the Auth user's `registration_idempotency_hash` metadata marker.
- `claim_registration_rate_limits` checks the email and device buckets under deterministically ordered locks and increments neither bucket unless both checks pass. The `rate_limits_consumed` marker is committed in the same transaction, preventing retry double-consumption.
- Cancellation requires the active lease, matching generation, no attached Auth user, and no Auth user with the idempotency marker. It changes the attempt to terminal `failed` rather than deleting the idempotency tombstone.
- `cleanup_stale_registration_attempts` runs inside the reservation RPC only after the challenge row, nonce, device, platform, public key, expiry, and single-use state have been validated and the challenge has been consumed transactionally. It marks expired Auth-less reservations failed and finalizes an Auth user that was created before a process crash when the stored metadata matches the original attempt.
- The unleased legacy RPC overloads are revoked from `service_role`; the updated Edge Function must be deployed in coordination with migration 003.

## Product/security boundaries preserved

- `email_confirm: true` remains unchanged. Email confirmation is not enabled.
- Login from another device remains allowed. The device restriction applies only to creating a new account.
- Logout does not release device ownership.
- Successful account deletion releases ownership through `registered_devices.registered_user_id ON DELETE SET NULL`.
- No Google Play Integrity dependency was introduced.
- No service-role key or device private key is placed in Flutter.

## Validation performed in the isolated candidate

- `tests/static_contract_check.py`: PASS.
- `tests/sql_contract_check.py`: 14/14 PASS. This is a source-contract check, not a PostgreSQL execution test.
- `tests/device_protocol_interop_test.mjs`: PASS. Generates a P-256 key, converts a DER signature to P1363, verifies it with WebCrypto, and rejects a tampered message.
- TypeScript `tsc --noEmit` for both Edge Functions: PASS using local declarations for Deno and the remote Supabase module. This is not a Deno runtime test.
- Swift syntax parse: PASS. This is not an Xcode/iOS build.
- Python test syntax compilation: PASS.

Not performed: PostgreSQL migration execution, Supabase Edge runtime test, Flutter analyze/test on the modified project, Android build/device test, iOS Xcode build/device test, migration application, or deployment.

## Important rollout warning

Migration 003 revokes the old unleased registration RPCs from `service_role`. Do not apply it while an old `register-account` Edge Function is still serving requests. The migration and both updated Edge Functions must be rolled out as one controlled Stage change. No deployment is included in this package.
