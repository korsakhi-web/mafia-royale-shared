import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const GENERIC_LOGIN_FAILURE = { code: "LOGIN_FAILED", message: "نام کاربری یا رمز عبور نادرست است." };

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function errorResponse(status: number, code: string, message: string): Response {
  return json(status, { success: false, error: { code, message } });
}

function genericLoginFailure(): Response {
  return errorResponse(401, GENERIC_LOGIN_FAILURE.code, GENERIC_LOGIN_FAILURE.message);
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

async function hmacHex(secret: string, value: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  return Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value))),
    (b) => b.toString(16).padStart(2, "0")).join("");
}

function rpcObject(value: unknown): Record<string, unknown> {
  if (Array.isArray(value)) return (value[0] ?? {}) as Record<string, unknown>;
  if (value && typeof value === "object") return value as Record<string, unknown>;
  return {};
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return errorResponse(405, "METHOD_NOT_ALLOWED", "درخواست معتبر نیست.");

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > 8192) {
    return errorResponse(413, "REQUEST_TOO_LARGE", "درخواست معتبر نیست.");
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const idempotencySecret = Deno.env.get("IDEMPOTENCY_HMAC_SECRET");
  if (!supabaseUrl || !anonKey || !serviceRoleKey || !idempotencySecret) {
    return errorResponse(500, "SERVER_CONFIGURATION_ERROR", "سرویس ورود موقتاً در دسترس نیست.");
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return errorResponse(400, "INVALID_REQUEST", "درخواست ورود معتبر نیست.");
  }

  const username = isString(body.username) ? body.username.trim().toLowerCase() : "";
  const password = isString(body.password) ? body.password : "";
  if (!/^[a-z0-9]{3,20}$/.test(username) || password.length < 8 || password.length > 128) {
    return genericLoginFailure();
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    // Per-username rate limit, keyed on an HMAC of the username so the raw
    // identifier is never persisted or logged.
    const usernameHash = await hmacHex(idempotencySecret, `login-username:${username}`);
    const rate = await admin.rpc("consume_registration_rate_limit", {
      p_bucket_hash: usernameHash,
      p_limit: 10,
      p_window_seconds: 900,
    });
    if (rate.error || rate.data !== true) {
      return errorResponse(429, "LOGIN_RATE_LIMITED", "تلاش‌های ورود بیش از حد مجاز است. کمی بعد دوباره تلاش کنید.");
    }

    // Resolve the internal Auth identifier server-side only. The response is
    // the same for an unknown username and a wrong password.
    const resolved = await admin.rpc("get_login_identity", { p_username: username });
    if (resolved.error || !isString(resolved.data) || resolved.data.length === 0) {
      return genericLoginFailure();
    }
    const authEmail = resolved.data;

    const userClient = createClient(supabaseUrl, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const signed = await userClient.auth.signInWithPassword({
      email: authEmail,
      password,
    });
    if (signed.error || !signed.data.session) {
      return genericLoginFailure();
    }

    // Only Supabase-issued session fields travel to the client. No email, no
    // internal Auth user id, no metadata.
    return json(200, {
      success: true,
      session: {
        access_token: signed.data.session.access_token,
        refresh_token: signed.data.session.refresh_token,
        expires_in: signed.data.session.expires_in,
        token_type: signed.data.session.token_type,
      },
    });
  } catch {
    // Never log request bodies, passwords, or resolved identifiers.
    return errorResponse(500, "SERVER_ERROR", "ورود اکنون انجام نشد. کمی بعد دوباره تلاش کنید.");
  }
});
