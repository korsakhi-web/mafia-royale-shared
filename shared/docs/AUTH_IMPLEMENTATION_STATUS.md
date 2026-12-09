# Mafia Royale Authentication Implementation Status

Date: 2026-11-30

## Implemented in this source revision

- The Flutter auth contract is email-first for login.
- Registration requires email, unique username, display name, password, selected avatar, install identity, platform, and an idempotency key.
- The registration contract explicitly delegates the multi-step account/profile/device workflow to the server-side `register-account` Edge Function.
- Password recovery is expressed as a provider operation using email and must return a generic response that does not disclose account existence.
- The registration form now validates email as required.
- The login form now accepts email rather than username.
- Login, registration, and password-recovery UI handlers call the configured provider boundary when one exists. When no provider is configured, they fail closed and explain that authentication is not available yet.
- A secure random app-install identifier and pending idempotency key are stored using the already-installed `flutter_secure_storage` package.
- `AppUser` now represents the primary email and avatar character while retaining legacy profile fields for migration compatibility.
- Auth error codes include device registration, email, rate-limit, and account-deletion cases.
- Nakama's configured host was aligned with the last confirmed project address `10.139.173.190`.

## Implemented in the current Supabase integration worktree

- Added `supabase_flutter: ^2.18.3` (already present in the supplied `pubspec.yaml` and lockfile).
- Added `SupabaseAuthProvider` for login, restore, registration through the server Edge Function,
  password recovery, password change, logout, and server-mediated account deletion.
- Supabase Auth's serialized session is stored through `flutter_secure_storage`, not the
  SDK's default SharedPreferences storage.
- `main.dart` initializes Supabase from compile-time public values only and fails closed
  when configuration is absent.
- Added a SQL migration, `register-account` and `delete-account` Edge Functions, and
  `supabase/config.toml`.
- Added GitHub workflows for Flutter validation/iOS build and daily read-only Supabase
  activity checks.
- Corrected local session cleanup so a failed account deletion does not clear local
  identity metadata or imply that the server released device ownership.

## Not yet deployed or fully verified

- SQL migration and Edge Functions have not been applied to the hosted project.
- Supabase Edge Function secrets and GitHub repository variable have not been configured.
- Email confirmation is currently auto-confirmed by the registration function to preserve
  the approved immediate-sign-in contract. This is a production security decision that
  must be revisited before launch.
- Password recovery redirect/deep-link configuration is not complete.
- No concrete Supabase-to-Nakama JWT verification/identity exchange exists yet. The
  `NakamaAuthBridge` remains a contract only.
- Flutter/Dart analysis and tests could not be run in this working environment because
  Flutter and Dart executables are unavailable.
- The supplied source ZIP omitted the `assets/` directory and a complete Flutter build
  cannot be validated until the original assets are restored.

## Security notes

- The install identifier is an app-install identifier, not immutable proof of physical device identity. Reinstalling or clearing app data may produce a new value.
- The raw install identifier must be hashed server-side before persistence in `registered_devices`.
- The idempotency key is retained locally until the provider reports successful registration, allowing a retry to reuse the same key.
- Client code must never receive or contain the Supabase service-role key.
- Nakama player WebSocket/match operations must wait until the server-side identity bridge returns a valid Nakama session.

## Validation status

- ZIP integrity was verified before editing.
- Source-level references and relative imports are being checked.
- Flutter/Dart analysis and tests could not be executed in this working environment because the Flutter and Dart executables are unavailable. No SDK download was performed.
- A real Nakama connection test was not run from this environment.
