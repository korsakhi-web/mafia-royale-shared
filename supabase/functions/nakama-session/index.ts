import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// Short-lived Nakama assertion lifetime. The assertion authorizes exactly one
// authenticateCustom call and is worthless after expiry.
const ASSERTION_TTL_SECONDS = 120;

function json(status: number, body: Record<string, unknown>): Response {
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
    "raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  return Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value))),
    (b) => b.toString(16).padStart(2, "0")).join("");
}

function hexToBase64Url(hexString: string): string {
  const bytes = new Uint8Array(hexString.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hexString.slice(i * 2, i * 2 + 2), 16);
  }
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function rpcObject(value: unknown): Record<string, unknown> {
  if (Array.isArray(value)) return (value[0] ?? {}) as Record<string, unknown>;
  if (value && typeof value === "object") return value as Record<string, unknown>;
  return {};
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return errorResponse(405, "METHOD_NOT_ALLOWED", "درخواست معتبر نیست.");

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const hmacSecret = Deno.env.get("NAKAMA_AUTH_HMAC_SECRET");
  if (!supabaseUrl || !anonKey || !serviceRoleKey || !hmacSecret) {
    return errorResponse(500, "SERVER_CONFIGURATION_ERROR", "سرویس بازی موقتاً در دسترس نیست.");
  }

  try {
    // Identity comes only from the verified bearer token. Any client-supplied
    // user id is ignored entirely.
    const authorization = request.headers.get("Authorization");
    if (!authorization) {
      return errorResponse(401, "SESSION_EXPIRED", "نشست شما منقضی شده است.");
    }
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const identity = await userClient.auth.getUser();
    if (identity.error || !identity.data.user) {
      return errorResponse(401, "SESSION_EXPIRED", "نشست شما منقضی شده است.");
    }
    const userId = identity.data.user.id;

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Fail-closed: deletion in progress or an unknown/missing identity mapping
    // blocks session issuance. Nakama itself reserves/completes the mapping.
    const status = await admin.rpc("account_status_check", { p_supabase_user_id: userId });
    if (status.error) {
      return errorResponse(503, "STATUS_UNAVAILABLE", "وضعیت حساب قابل تأیید نیست. کمی بعد تلاش کنید.");
    }
    const statusState = rpcObject(status.data);
    if (statusState.allowed !== true) {
      return errorResponse(403, "ACCOUNT_BLOCKED", "حساب شما امکان ورود به بازی را ندارد.");
    }

    // One random nonce per assertion, consumed atomically by the Nakama
    // runtime, so a captured assertion cannot be replayed inside its TTL.
    const nonceBytes = crypto.getRandomValues(new Uint8Array(32));
    const nonce = hexToBase64Url(Array.from(nonceBytes, (b) => b.toString(16).padStart(2, "0")).join(""));
    const nonceHash = Array.from(
      new Uint8Array(await crypto.subtle.digest("SHA-256", nonceBytes)),
      (b) => b.toString(16).padStart(2, "0"),
    ).join("");
    const stored = await admin.from("nakama_auth_nonces").insert({
      nonce_hash: nonceHash,
      purpose: "nakama_assertion",
      expires_at: new Date(Date.now() + (ASSERTION_TTL_SECONDS + 60) * 1000).toISOString(),
    });
    if (stored.error) {
      return errorResponse(503, "ASSERTION_UNAVAILABLE", "صدور مجوز بازی در دسترس نیست. کمی بعد تلاش کنید.");
    }

    const issuedAt = Math.floor(Date.now() / 1000);
    const expiresAt = issuedAt + ASSERTION_TTL_SECONDS;
    const canonical = JSON.stringify([
      "mafia-royale-nakama-assertion-v1",
      userId,
      nonce,
      issuedAt,
      expiresAt,
    ]);
    const signature = await hmacHex(hmacSecret, canonical);

    // The response carries only the assertion. No Supabase JWT, email, or user
    // metadata is echoed back.
    return json(200, {
      success: true,
      assertion: {
        user_id: userId,
        nonce,
        issued_at: issuedAt,
        expires_at: expiresAt,
        signature,
      },
    });
  } catch {
    // No tokens, secrets, or identifiers in logs.
    return errorResponse(500, "SERVER_ERROR", "ورود به بازی اکنون انجام نشد. کمی بعد تلاش کنید.");
  }
});
