# Mafia Royale Stage deployment checklist

Do not run this checklist against Production. The current target is the Stage project.

## Before touching Supabase

- [ ] Rotate the exposed Nakama console/server/session/database secrets from
      `windows/mesterblack.st` in the actual server environment.
- [ ] Restore the original `assets/` folder to the Flutter repository.
- [ ] Decide the production email-verification flow. The current registration function
      auto-confirms email and is not approved for public production launch.
- [ ] Confirm that the target project is `mafia-royale-stage`.
- [ ] Export/backup any existing Stage data before applying the migration.

## Supabase dashboard

- [ ] Review and apply `supabase/migrations/202612040001_auth_foundation.sql` once.
- [ ] Verify RLS is enabled on `profiles`, `registered_devices`,
      `registration_attempts`, `registration_rate_limits`, and `project_heartbeat`.
- [ ] Verify Data API exposure includes only the required `profiles` and
      `project_heartbeat` tables. Do not expose device/attempt/rate-limit tables.
- [ ] Confirm server-managed secrets exist: `SUPABASE_URL`,
      `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
- [ ] Add independent `DEVICE_HASH_SECRET` and `IDEMPOTENCY_HMAC_SECRET` values.
- [ ] Deploy `register-account` and `delete-account`.
- [ ] Test that anon/authenticated roles cannot read or write registered device ownership.
- [ ] Configure the Auth redirect allow-list for `mafia-royale://auth-callback` after
      the native deep-link configuration is completed.

## GitHub

- [ ] Add repository Actions variable `SUPABASE_PUBLISHABLE_KEY`.
- [ ] Do not add the Supabase Secret/service-role key or database password.
- [ ] Run `Supabase project activity check` manually after the migration is applied.
- [ ] Confirm daily scheduled runs are succeeding.
- [ ] Confirm `Mafia Royale iOS Build` passes after restoring assets.

## Required acceptance tests before online user testing

- [ ] Unique username enforced under concurrent registrations.
- [ ] One successful registration per server-known install identity.
- [ ] Same install identity can register again only after complete account deletion.
- [ ] Login from a second device does not change registration ownership.
- [ ] Duplicate idempotency request does not create another account or referral code.
- [ ] Referral codes begin at 1, remain globally unique, and are never recycled.
- [ ] Profile RLS prevents cross-user reads and unauthorized field updates.
- [ ] Failed account deletion leaves the device owner unchanged.
- [ ] Successful account deletion releases the device for a later registration.
- [ ] No password, access token, refresh token, raw install ID, or server key appears in logs.
- [ ] Nakama session cannot be created from an unverified Supabase token.
