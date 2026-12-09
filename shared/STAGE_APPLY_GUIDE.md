# Stage Apply Guide

## Safety

This package is a source overlay only. It does not apply SQL, deploy Edge Functions, change secrets, restart services, or target Production.

## Files

- `DEVICE_IDENTITY_V2_SOURCE_PATCH.diff`: unified source patch generated against the recovered pre-device-identity source archive.
- `overlay/`: complete replacement/addition files for manual comparison.
- `supabase/migrations/202612040003_registration_recovery_hardening.sql`: additional recovery hardening migration.
- `tests/`: offline static and cryptographic interoperability tests.

## Before applying to the user's working tree

1. Confirm the current working tree still contains the same auth foundation and device identity base files used to generate this patch. The user's local tree has uncommitted work, so do not use `git reset`, `git checkout`, `git clean`, or overwrite unrelated files.
2. Run `patch --dry-run -p1` against the project root with the supplied patch. If any hunk fails, stop and reconcile manually. Do not force the patch.
3. Create a separate backup of every target file before application. Do not replace unrelated files from the full-source archive.
4. Apply only after confirming the patch matches the current files.
5. Run Flutter analyze and tests using the user's installed Flutter SDK.

## Supabase rollout

Migrations 001, 002, and 003 must be reviewed and executed only in an isolated Stage project. Migration 003 revokes the unleased legacy RPC overloads from `service_role`; it must be coordinated with deployment of the updated `register-account` and `device-challenge` Edge Functions. Do not apply migration 003 while the old Edge Function is serving traffic.

No deployment or migration command is included here.
