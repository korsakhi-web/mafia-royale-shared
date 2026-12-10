import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const allowedCharacters = new Set([
  "victor_black",
  "victoria_rossi",
  "don_carlo",
  "alexia_morgan",
  "arthur_graves",
]);
const allowedPlatforms = new Set(["android", "ios"]);

type JsonMap = Record<string, unknown>;

function json(status: number, body: JsonMap): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function errorResponse(status: number, code: string, message: string): Response {
  return json(status, { success: false, error: { code, message } });
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

async function hmacHex(secret: string, value: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function rpcObject(value: unknown): JsonMap {
  if (Array.isArray(value)) return (value[0] ?? {}) as JsonMap;
  if (value && typeof value === "object") return value as JsonMap;
  return {};
}

function fromBase64(value: string): Uint8Array {
  return Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
}
function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return errorResponse(405, "METHOD_NOT_ALLOWED", "درخواست معتبر نیست.");

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const deviceHashSecret = Deno.env.get("DEVICE_HASH_SECRET");
  const idempotencySecret = Deno.env.get("IDEMPOTENCY_HMAC_SECRET");
  const aliasDomain = Deno.env.get("AUTH_ALIAS_DOMAIN");
  if (!supabaseUrl || !serviceRoleKey || !deviceHashSecret || !idempotencySecret || !aliasDomain) {
    return errorResponse(500, "SERVER_CONFIGURATION_ERROR", "سرویس ثبت‌نام موقتاً در دسترس نیست.");
  }

  let body: JsonMap;
  try {
    body = await request.json();
  } catch {
    return errorResponse(400, "INVALID_REQUEST", "درخواست ثبت‌نام معتبر نیست.");
  }

  const email = isString(body.email) ? body.email.trim().toLowerCase() : "";
  const password = isString(body.password) ? body.password : "";
  const username = isString(body.username) ? body.username.trim().toLowerCase() : "";
  const displayName = isString(body.display_name) ? body.display_name.trim() : "";
  const avatarCharacter = isString(body.avatar_character) ? body.avatar_character : "";
  const deviceInstallId = isString(body.device_install_id) ? body.device_install_id : "";
  const platform = isString(body.platform) ? body.platform : "";
  const idempotencyKey = isString(body.idempotency_key) ? body.idempotency_key : "";
  const publicKey = isString(body.public_key) ? body.public_key : "";
  const challengeId = isString(body.challenge_id) ? body.challenge_id : "";
  const challengeNonce = isString(body.challenge_nonce) ? body.challenge_nonce : "";
  const deviceSignature = isString(body.device_signature) ? body.device_signature : "";

  // Recovery email is optional. An empty email means the account is created
  // against a server-derived alias so Supabase Auth can authenticate it; the
  // alias is never returned to any client.
  if (email !== "" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return errorResponse(400, "INVALID_EMAIL", "ایمیل معتبر نیست.");
  }
  if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return errorResponse(400, "INVALID_PASSWORD", "رمز عبور باید حداقل ۸ کاراکتر و شامل حروف انگلیسی و عدد باشد.");
  }
  if (!/^[a-z0-9]{3,20}$/.test(username)) {
    return errorResponse(400, "INVALID_USERNAME", "نام کاربری باید ۳ تا ۲۰ حرف یا عدد انگلیسی باشد.");
  }
  if (displayName.length < 1 || displayName.length > 40) {
    return errorResponse(400, "INVALID_DISPLAY_NAME", "نام نمایشی معتبر نیست.");
  }
  if (!allowedCharacters.has(avatarCharacter)) {
    return errorResponse(400, "INVALID_CHARACTER", "شخصیت انتخاب‌شده معتبر نیست.");
  }
  if (!allowedPlatforms.has(platform)) {
    return errorResponse(400, "INVALID_PLATFORM", "نوع دستگاه معتبر نیست.");
  }
  const validDeviceId = platform === "android"
    ? /^[a-fA-F0-9]{16}$/.test(deviceInstallId)
    : /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(deviceInstallId);
  if (!validDeviceId) {
    return errorResponse(400, "INVALID_DEVICE_ID", "شناسه دستگاه معتبر نیست.");
  }
  if (!/^[a-fA-F0-9]{48}$/.test(idempotencyKey)) {
    return errorResponse(400, "INVALID_IDEMPOTENCY_KEY", "شناسه درخواست معتبر نیست.");
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(challengeId) ||
      !/^[A-Za-z0-9_-]{43}$/.test(challengeNonce) ||
      !/^[A-Za-z0-9+/]{87}=$/.test(publicKey) ||
      !/^[A-Za-z0-9+/]{86}==$/.test(deviceSignature)) {
    return errorResponse(400, "DEVICE_PROOF_REQUIRED", "تأیید هویت دستگاه انجام نشد.");
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    const deviceHash = await hmacHex(deviceHashSecret, deviceInstallId);
    const idempotencyHash = await hmacHex(idempotencySecret, idempotencyKey);
    const leaseToken = hex(crypto.getRandomValues(new Uint8Array(32)));
    const leaseTokenHash = await hmacHex(idempotencySecret, `registration-lease:${leaseToken}`);
    const nonceBytes = fromBase64(challengeNonce.replaceAll("-", "+").replaceAll("_", "/") + "=".repeat((4 - challengeNonce.length % 4) % 4));
    if (nonceBytes.length !== 32) {
      return errorResponse(400, "INVALID_DEVICE_PROOF", "امضای دستگاه معتبر نیست.");
    }
    const nonceHash = hex(new Uint8Array(await crypto.subtle.digest("SHA-256", nonceBytes)));
    const publicKeyBytes = fromBase64(publicKey);
    const signatureBytes = fromBase64(deviceSignature);
    if (publicKeyBytes.length !== 65 || publicKeyBytes[0] !== 4 || signatureBytes.length !== 64) {
      return errorResponse(400, "INVALID_DEVICE_PROOF", "امضای دستگاه معتبر نیست.");
    }
    const authEmail = email !== "" ? email : `${await hmacHex(aliasDomain + ":", username)}@${aliasDomain}`;
    const canonical = JSON.stringify([
      "mafia-royale-device-registration-v1",
      challengeId,
      challengeNonce,
      deviceInstallId,
      platform,
      idempotencyKey,
      email,
      username,
      displayName,
      avatarCharacter,
    ]);
    const importedKey = await crypto.subtle.importKey(
      "raw", publicKeyBytes, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"],
    );
    const signatureValid = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      importedKey,
      signatureBytes,
      new TextEncoder().encode(canonical),
    );
    if (!signatureValid) return errorResponse(401, "INVALID_DEVICE_SIGNATURE", "تأیید هویت دستگاه ناموفق بود.");

    const fingerprint = await hmacHex(
      idempotencySecret,
      JSON.stringify({ authEmail, password, username, displayName, avatarCharacter, deviceHash, platform }),
    );

    const reservationResult = await admin.rpc("reserve_registration_with_challenge", {
      p_challenge_id: challengeId,
      p_nonce_hash: nonceHash,
      p_device_id_hash: deviceHash,
      p_platform: platform,
      p_public_key: publicKey,
      p_idempotency_key_hash: idempotencyHash,
      p_request_fingerprint: fingerprint,
      p_username: username,
      p_display_name: displayName,
      p_avatar_character: avatarCharacter,
      p_lease_token_hash: leaseTokenHash,
    });
    if (reservationResult.error) {
      return errorResponse(500, "SERVER_ERROR", "ثبت‌نام اکنون انجام نشد. دوباره تلاش کنید.");
    }

    const reservation = rpcObject(reservationResult.data);
    if (reservation.status === "completed") {
      return json(200, { success: true, user_id: reservation.user_id, next_action: "sign_in" });
    }
    if (reservation.status === "in_progress") {
      const retryAfter = Number(reservation.retry_after_seconds ?? 30);
      return json(409, {
        success: false,
        error: {
          code: "REGISTRATION_IN_PROGRESS",
          message: "درخواست ثبت‌نام قبلی هنوز در حال اجراست. کمی بعد دوباره تلاش کنید.",
          retry_after_seconds: Number.isFinite(retryAfter) ? Math.max(1, retryAfter) : 30,
        },
      });
    }
    if (reservation.status === "error") {
      const code = String(reservation.code ?? "SERVER_ERROR");
      if (code === "INVALID_DEVICE_CHALLENGE") {
        return errorResponse(401, code, "درخواست تأیید دستگاه منقضی یا قبلاً مصرف شده است.");
      }
      if (code === "DEVICE_ALREADY_REGISTERED") {
        return errorResponse(409, code, "این دستگاه قبلاً برای ساخت حساب استفاده شده است.");
      }
      if (code === "USERNAME_ALREADY_EXISTS") {
        return errorResponse(409, code, "این نام کاربری قبلاً انتخاب شده است.");
      }
      if (code === "ACCOUNT_DELETED") {
        return errorResponse(409, code, "حساب قبلی حذف شده است. برای ثبت‌نام جدید دوباره تلاش کنید.");
      }
      return errorResponse(409, code, "درخواست ثبت‌نام قابل قبول نیست.");
    }
    let resumedUserId = isString(reservation.user_id) ? reservation.user_id : "";
    const leaseGeneration = Number(reservation.lease_generation);
    if (reservation.status !== "reserved" || !Number.isSafeInteger(leaseGeneration) || leaseGeneration < 1) {
      return errorResponse(503, "REGISTRATION_STATUS_UNCONFIRMED", "مالکیت درخواست ثبت‌نام قابل تأیید نیست. دوباره تلاش کنید.");
    }

    const emailBucket = await hmacHex(idempotencySecret, `email:${authEmail}`);
    const deviceBucket = await hmacHex(idempotencySecret, `device:${deviceHash}`);
    const limits = await admin.rpc("claim_registration_rate_limits", {
      p_idempotency_key_hash: idempotencyHash,
      p_lease_token_hash: leaseTokenHash,
      p_lease_generation: leaseGeneration,
      p_email_bucket_hash: emailBucket,
      p_device_bucket_hash: deviceBucket,
      p_email_limit: 5,
      p_device_limit: 3,
      p_window_seconds: 3600,
    });
    if (limits.error) {
      const cancelled = await admin.rpc("cancel_registration_attempt", {
        p_idempotency_key_hash: idempotencyHash,
        p_lease_token_hash: leaseTokenHash,
        p_lease_generation: leaseGeneration,
      });
      if (cancelled.error || rpcObject(cancelled.data).status !== "failed") {
        return errorResponse(503, "REGISTRATION_STATUS_UNCONFIRMED", "وضعیت رزرو ثبت‌نام در حال بازیابی است. کمی بعد تلاش کنید.");
      }
      return errorResponse(503, "RATE_LIMIT_UNAVAILABLE", "ثبت‌نام اکنون در دسترس نیست. کمی بعد دوباره تلاش کنید.");
    }
    if (limits.data !== true) {
      const cancelled = await admin.rpc("cancel_registration_attempt", {
        p_idempotency_key_hash: idempotencyHash,
        p_lease_token_hash: leaseTokenHash,
        p_lease_generation: leaseGeneration,
      });
      if (cancelled.error || rpcObject(cancelled.data).status !== "failed") {
        return errorResponse(503, "REGISTRATION_STATUS_UNCONFIRMED", "وضعیت رزرو ثبت‌نام در حال بازیابی است. کمی بعد تلاش کنید.");
      }
      return errorResponse(429, "REGISTRATION_RATE_LIMITED", "تعداد درخواست‌های ثبت‌نام بیش از حد مجاز است. یک ساعت دیگر دوباره تلاش کنید.");
    }

    if (!resumedUserId) {
      const recovered = await admin.rpc("find_registration_auth_user", {
        p_idempotency_key_hash: idempotencyHash,
      });
      if (recovered.error) {
        return errorResponse(503, "REGISTRATION_STATUS_UNCONFIRMED", "وضعیت حساب قبلی قابل بازیابی نیست. کمی بعد دوباره تلاش کنید.");
      }
      if (isString(recovered.data) && recovered.data.length > 0) {
        resumedUserId = recovered.data;
      }
    }

    let userId = resumedUserId;
    if (!userId) {
      const created = await admin.auth.admin.createUser({
        email: authEmail,
        password,
        email_confirm: email !== "",
        user_metadata: {
          username,
          display_name: displayName,
          avatar_character: avatarCharacter,
          registration_idempotency_hash: idempotencyHash,
          has_recovery_email: email !== "",
        },
      });

      if (created.error || !created.data.user) {
        const recovered = await admin.rpc("find_registration_auth_user", {
          p_idempotency_key_hash: idempotencyHash,
        });
        if (recovered.error) {
          return errorResponse(503, "REGISTRATION_STATUS_UNCONFIRMED", "وضعیت ایجاد حساب در حال بررسی است. کمی بعد دوباره تلاش کنید.");
        }
        if (isString(recovered.data) && recovered.data.length > 0) {
          userId = recovered.data;
        } else {
          const detail = (created.error?.message ?? "").toLowerCase();
          const definiteNoCreate =
            detail.includes("already") || detail.includes("registered") ||
            detail.includes("exists") || detail.includes("rate") ||
            detail.includes("too many");
          if (definiteNoCreate) {
            const cancelled = await admin.rpc("cancel_registration_attempt", {
              p_idempotency_key_hash: idempotencyHash,
              p_lease_token_hash: leaseTokenHash,
              p_lease_generation: leaseGeneration,
            });
            if (cancelled.error || rpcObject(cancelled.data).status !== "failed") {
              return errorResponse(503, "REGISTRATION_STATUS_UNCONFIRMED", "وضعیت ثبت‌نام در حال بازیابی است. کمی بعد دوباره تلاش کنید.");
            }
            if (detail.includes("already") || detail.includes("registered") || detail.includes("exists")) {
              // One generic response for both a taken username and a taken
              // recovery email, so account existence is never disclosed.
              return errorResponse(409, "REGISTRATION_IDENTITY_EXISTS", "این اطلاعات قبلاً برای حساب دیگری استفاده شده است.");
            }
            if (detail.includes("rate") || detail.includes("too many")) {
              return errorResponse(429, "EMAIL_RATE_LIMITED", "درخواست‌های زیادی ارسال شده است. کمی بعد دوباره تلاش کنید.");
            }
            return errorResponse(400, "REGISTRATION_FAILED", "ثبت‌نام انجام نشد. اطلاعات را بررسی کنید.");
          }
          // Unknown createUser failure may be a lost acknowledgement. Keep the
          // reservation and retry/read back; never delete a possibly-created user.
          return errorResponse(503, "REGISTRATION_STATUS_UNCONFIRMED", "وضعیت ایجاد حساب در حال بررسی است. کمی بعد دوباره تلاش کنید.");
        }
      } else {
        userId = created.data.user.id;
      }
    }

    const attached = await admin.rpc("set_registration_auth_user", {
      p_idempotency_key_hash: idempotencyHash,
      p_auth_user_id: userId,
      p_lease_token_hash: leaseTokenHash,
      p_lease_generation: leaseGeneration,
    });
    if (attached.error || rpcObject(attached.data).status !== "attached" &&
        rpcObject(attached.data).status !== "completed") {
      // The Auth user may already exist. Never compensate while persistence
      // acknowledgement is uncertain; retry with the same idempotency key.
      return errorResponse(503, "REGISTRATION_STATUS_UNCONFIRMED", "حساب ایجاد شده و وضعیت ثبت‌نام در حال بازیابی است. دوباره تلاش کنید.");
    }
    const completed = await admin.rpc("complete_registration", {
      p_idempotency_key_hash: idempotencyHash,
      p_auth_user_id: userId,
      p_device_id_hash: deviceHash,
      p_username: username,
      p_display_name: displayName,
      p_avatar_character: avatarCharacter,
      p_platform: platform,
      p_lease_token_hash: leaseTokenHash,
      p_lease_generation: leaseGeneration,
    });

    if (completed.error || rpcObject(completed.data).status !== "completed") {
      // Read back before compensating: a lost acknowledgement must not delete
      // an account whose profile/device transaction actually committed.
      const readback = await admin.rpc("get_registration_attempt", {
        p_idempotency_key_hash: idempotencyHash,
      });
      if (readback.error) {
        // An unavailable readback is not proof of rollback. Preserve the Auth
        // user and reservation rather than risking deletion after a committed
        // profile/device transaction. An idempotent retry can reconcile it.
        return errorResponse(503, "REGISTRATION_STATUS_UNCONFIRMED", "وضعیت ثبت‌نام در حال بررسی است. کمی بعد دوباره تلاش کنید.");
      }
      const state = rpcObject(readback.data);
      if (state.status === "account_deleted") {
        return errorResponse(409, "ACCOUNT_DELETED", "حساب قبلی حذف شده است. برای ثبت‌نام جدید دوباره تلاش کنید.");
      }
      if (state.status !== "completed") {
        // Auth user ID is already durably attached to the reservation. Preserve
        // both and let an idempotent retry resume complete_registration.
        return errorResponse(503, "REGISTRATION_STATUS_UNCONFIRMED", "تکمیل ثبت‌نام در حال بازیابی است. کمی بعد دوباره تلاش کنید.");
      }
    }

    return json(200, { success: true, user_id: userId, next_action: "sign_in" });
  } catch {
    // Do not log request bodies, passwords, tokens, or raw install identifiers.
    return errorResponse(500, "SERVER_ERROR", "ثبت‌نام اکنون انجام نشد. کمی بعد دوباره تلاش کنید.");
  }
});
