# Mafia Royale - Supabase implementation package

Status: implementation prepared locally; **not deployed** to the Supabase project.
Project: `mafia-royale-stage` (`https://higdsxppqyhgpaaicnad.supabase.co`).

## What is included

- Flutter `SupabaseAuthProvider` implementing the existing `AuthProvider` contract.
- Supabase initialization using compile-time values. No project key is committed.
- Supabase Auth access/refresh session persistence is redirected from the SDK default
  SharedPreferences store to `flutter_secure_storage` (OS-backed secure storage).
- Email/password login, session restore, password recovery request, password change,
  server-mediated account deletion, and server-mediated registration.
- SQL migration for profiles, device ownership, referral codes, registration idempotency,
  registration rate limits, RLS, and a minimal keepalive read target.
- `register-account` and `delete-account` Edge Functions.
- GitHub Actions for Flutter validation/iOS build and a daily Supabase activity request.
- Root `.gitignore`; local Android SDK paths, build caches, backups, and the local
  Nakama secret bundle are excluded from the delivery archive.

## Critical security properties

- The Flutter app receives only the Supabase Publishable key. It must never contain
  `sb_secret_*`, `service_role`, database passwords, Nakama server keys, or signing keys.
- Edge Functions use Supabase-managed server secrets. `DEVICE_HASH_SECRET` and
  `IDEMPOTENCY_HMAC_SECRET` must be generated independently and kept only in the
  Supabase Edge Function secret store.
- `registered_devices` has no client grants or client RLS policies. The client cannot
  register, transfer, or release device ownership directly.
- A device is considered eligible again only after the corresponding Auth user is
  successfully deleted. The foreign key uses `ON DELETE SET NULL`; a failed delete
  leaves the owner reference intact.
- Login from another device does not change registration ownership.
- Referral codes are allocated from a global PostgreSQL sequence starting at 1,
  unique and never recycled. PostgreSQL sequences can contain gaps after rollbacks;
  this implementation does not promise gapless numbering.
- RLS is enabled on all tables introduced by the migration. Only a user's own profile
  is readable, and the client can update only `display_name` and `avatar_character`.
- The keepalive table contains only a constant marker and exposes read-only access.
- Registration has server-side per-email and per-install rate limits (5 and 3 attempts
  per hour respectively). This is not a substitute for CAPTCHA / IP-level abuse
  protection; those protections remain required before public launch.

## Important limitation: device identity

The current Flutter install ID is a cryptographically random app-install identifier
stored in secure storage. It is not hardware attestation. Reinstalling or clearing app
data can produce a new identifier. This implementation enforces one successful
registration per server-known install ID, not an unbreakable one-account-per-physical-
phone guarantee. Play Integrity / App Attest integration is a separate hardening task.

## Important limitation: email verification policy

The current `register-account` implementation creates the Auth user with
`email_confirm: true` so the already-approved one-request registration flow can finish
and sign the user in immediately. This means the supplied email is not proven to belong
to the registrant at registration time. Before production, choose and implement the
email-verification flow (including a verified redirect/deep-link and handling of
unconfirmed registrations). Do not describe the current flow as verified-email auth.

## Before deployment

1. Confirm the project is the intended Stage project and take a database export if it
   already contains data. The migration is additive but should still be reviewed.
2. In Supabase SQL Editor, inspect and then apply
   `supabase/migrations/202612040001_auth_foundation.sql` once.
3. In Supabase Edge Function secrets, ensure the platform-managed
   `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` are present.
4. Add two independent random secrets to Edge Function secrets:
   - `DEVICE_HASH_SECRET`
   - `IDEMPOTENCY_HMAC_SECRET`
   Use at least 32 random bytes for each. Never paste them into chat or commit them.
5. Deploy `register-account` and `delete-account` from this folder. The config keeps
   `register-account` public (it validates its own input) and requires JWT verification
   for `delete-account`.
6. In GitHub repository Settings -> Secrets and variables -> Actions -> Variables,
   create `SUPABASE_PUBLISHABLE_KEY` with the project's `sb_publishable_...` key.
   The key is public by design; do not put the Secret key there.
7. Run `Supabase project activity check` manually once and inspect the Actions log.
8. Configure the app build with:

   ```bash
   flutter run \
     --dart-define=SUPABASE_URL=https://higdsxppqyhgpaaicnad.supabase.co \
     --dart-define=SUPABASE_PUBLISHABLE_KEY=YOUR_SB_PUBLISHABLE_KEY
   ```

   Do not put the actual key in source control. For release builds, inject the same
   values through the secure build environment.

## GitHub keepalive behavior

Supabase's current Free-plan guidance says projects with too little user database
activity over a 7-day window may be paused. It also says real API calls from an
application count as activity and a few requests per day are typically enough, but
not guaranteed. The workflow makes one minimal read-only REST request daily and can
also be run manually. A failed workflow is visible in GitHub Actions.

This is best-effort protection, not an uptime guarantee. A Pro project is the
Supabase-documented way to avoid inactivity pausing. See the current policy:
https://supabase.com/docs/guides/platform/free-project-pausing

## Not yet completed / needs external access or additional product decisions

- SQL migration has not been applied to the hosted project.
- Edge Functions have not been deployed and secrets have not been configured.
- Auth email verification policy is still a production decision, as noted above.
- Password recovery deep-link redirect is not configured in the Supabase dashboard or
  native Android/iOS app manifests.
- Supabase-to-Nakama identity exchange is not implemented. The existing Nakama bridge
  is only an interface. Do not start game WebSockets based on a Supabase JWT.
- Device attestation is not implemented.
- The source ZIP supplied for this task omitted the `assets/` directory, so a complete
  Flutter build cannot be validated from this archive alone. The CI workflow now fails
  early with a clear message until the original assets are restored.
- Flutter and Dart executables are not installed in this working environment; no
  `flutter analyze`, `flutter test`, Android build, or iOS build has been run here.
- The checked-in package lockfile still records `pub.flutter-io.cn` as the hosted
  source for 109 entries. The GitHub build job rewrites only its temporary checkout's
  lockfile URLs to official `pub.dev`, then runs `flutter pub get --enforce-lockfile`.
  The recorded SHA-256 hashes must match the official archives; CI is the validation
  gate. The committed lockfile remains unchanged for the user's local mirror setup.

## Secret rotation required

The source archive contained a local file named `windows/mesterblack.st` with Nakama
console credentials, server keys, session-encryption keys, runtime keys, and database
passwords. It has been removed from this delivery and added to `.gitignore`. Treat all
values in that file as exposed: rotate the corresponding Nakama/Postgres credentials
and keys in the actual server configuration before any further deployment. Do not
reuse those values.
