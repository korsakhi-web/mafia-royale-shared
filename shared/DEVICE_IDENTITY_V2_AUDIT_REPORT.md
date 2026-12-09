# Mafia Royale Device Identity v2 - Audit Report

## Recovery result

Recovered from Library:
- `mafia_device_identity_implementation.zip`
- `mafia_device_identity_source.tar.gz`
- `mafia_royale_supabase_implementation.zip`
- `mafia_royale_supabase_patch.zip`
- `AUTH_API_SECURITY_SPEC.md`

The recovered implementation archive contains the complete signed-registration path: Android Keystore, iOS native signing, Flutter MethodChannel facade, `device-challenge`, signed `register-account`, and migration 002. The original package's embedded static contract check passed.

The source archive SHA-256 is `96b9fd6448fe7765e5ba0dfc023971b8fd043b26f061a68a0221257d31478d64`.

## Confirmed issues in recovered candidate v1

1. An expired reserved attempt without an Auth user could remain `in_progress` indefinitely. There was no lease/fencing token.
2. Email and device rate limits were consumed by separate RPC transactions. One bucket could be incremented when the other bucket denied the request.
3. `cancel_registration_attempt(text)` deleted any reserved attempt by idempotency hash without verifying current ownership or checking for a corresponding Auth user.
4. iOS used IDFV, while the later approved design specified a stable UUID stored in Keychain.
5. Challenge issuance did not run stale registration recovery.
6. The candidate had no test for native DER-to-P1363 interoperability with WebCrypto.

## Changes made in isolated v2 candidate

- Added migration 003 with lease token hashes, ten-minute generation-fenced leases, expiry, attempt status `failed`, and idempotent rate-limit consumption.
- Added stale reservation cleanup inside the reservation transaction, after the challenge has been validated and consumed. The current idempotency key is excluded so its own expired lease can be reclaimed. Other expired Auth-less reservations become terminal `failed`; matching Auth-created attempts are finalized atomically when stored metadata matches.
- Replaced unguarded cancellation calls with a lease-checked terminal transition that refuses to cancel when an Auth user exists.
- Updated Edge Function RPC signatures and removed the two sequential registration rate-limit RPC calls.
- Added client reset of the pending idempotency key only after confirmed terminal server errors. Ambiguous/transient failures retain the key for recovery.
- Replaced iOS IDFV with a `ThisDeviceOnly` Keychain UUID; added `.privateKeyUsage` to Secure Enclave key access control and bounds-checked DER conversion.
- Tightened challenge UUID/nonce/key/signature encodings, public-key import validation, challenge lifetime, and challenge rate-limit window.
- Added protocol interoperability and SQL/Edge source-contract tests.

## Validation matrix

| Check | Result | Scope |
|---|---|---|
| Static contract checks | PASS | Source assertions |
| SQL/Edge contract checks | 14/14 PASS | Source assertions, not DB execution |
| P-256 / DER / P1363 / WebCrypto | PASS | Node built-in crypto + WebCrypto |
| Edge TypeScript type check | PASS | `tsc` with local Deno/module declarations |
| Swift syntax parse | PASS | Parser only, no Xcode SDK |
| Python test syntax | PASS | `py_compile` |
| PostgreSQL migration execution | NOT RUN | No PostgreSQL parser/runtime in working container |
| Deno runtime | NOT RUN | Deno unavailable |
| Flutter analyze/test on v2 | NOT RUN | Flutter SDK unavailable in working container |
| Android build/runtime | NOT RUN | Android SDK unavailable in working container |
| iOS build/runtime | NOT RUN | Xcode unavailable in working container |
| Supabase migration/deployment | NOT RUN | Explicitly prohibited for this task |

## Remaining risks / next gates

- Execute migration 001/002/003 in an isolated disposable PostgreSQL/Supabase Stage project and test transaction behavior, grants, FK deletion, and all crash windows.
- Run Flutter analyze/test on the user's exact working tree after applying the patch.
- Confirm Android `minSdk` is at least 23 for Android Keystore EC key generation.
- Build with the exact market signing identity; Android ID scope changes with signing identity.
- Build and test iOS on a physical device, including Secure Enclave and fallback paths, and confirm Keychain behavior after uninstall/reinstall.
- Do not treat the protocol as hardware attestation.
- The current Android `applicationId` remains `com.example.mafia_game`; no package-ID change was made.
- No source changes have been applied to the user's local project. The patch is a candidate overlay for review/application.
