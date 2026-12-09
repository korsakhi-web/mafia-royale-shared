import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
function hex(bytes: Uint8Array): string {
  return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}
async function hmacHex(secret: string, value: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  return hex(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value))));
}
function isString(v: unknown): v is string { return typeof v === "string"; }

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json(405, { success: false, error: { code: "METHOD_NOT_ALLOWED" } });

  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const secret = Deno.env.get("DEVICE_HASH_SECRET");
  if (!url || !key || !secret) return json(500, { success: false, error: { code: "SERVER_CONFIGURATION_ERROR" } });

  try {
    const body = await request.json();
    const deviceId = isString(body.device_install_id) ? body.device_install_id : "";
    const platform = isString(body.platform) ? body.platform : "";
    const publicKey = isString(body.public_key) ? body.public_key : "";
    const validDeviceId = platform === "android"
      ? /^[a-fA-F0-9]{16}$/.test(deviceId)
      : platform === "ios"
        ? /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(deviceId)
        : false;
    if (!validDeviceId) {
      return json(400, { success: false, error: { code: "INVALID_DEVICE" } });
    }
    if (!/^[A-Za-z0-9+/]{87}=$/.test(publicKey)) {
      return json(400, { success: false, error: { code: "INVALID_PUBLIC_KEY" } });
    }
    const rawKey = Uint8Array.from(atob(publicKey), c => c.charCodeAt(0));
    if (rawKey.length !== 65 || rawKey[0] !== 4) {
      return json(400, { success: false, error: { code: "INVALID_PUBLIC_KEY" } });
    }
    try {
      await crypto.subtle.importKey("raw", rawKey, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    } catch {
      return json(400, { success: false, error: { code: "INVALID_PUBLIC_KEY" } });
    }
    const deviceHash = await hmacHex(secret, deviceId);
    const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
    const rateBucket = await hmacHex(secret, `device-challenge:${deviceHash}`);
    const rate = await admin.rpc("consume_registration_rate_limit", {
      p_bucket_hash: rateBucket,
      p_limit: 10,
      p_window_seconds: 600,
    });
    if (rate.error || rate.data !== true) {
      return json(429, { success: false, error: { code: "DEVICE_CHALLENGE_RATE_LIMITED" } });
    }
    await admin.from("device_registration_challenges")
      .delete()
      .lt("expires_at", new Date().toISOString());
    const nonceBytes = crypto.getRandomValues(new Uint8Array(32));
    const nonce = btoa(String.fromCharCode(...nonceBytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
    const nonceHash = await crypto.subtle.digest("SHA-256", nonceBytes);
    const challengeId = crypto.randomUUID();
    const inserted = await admin.from("device_registration_challenges").insert({
      id: challengeId,
      nonce_hash: hex(new Uint8Array(nonceHash)),
      device_id_hash: deviceHash,
      platform,
      public_key: publicKey,
      expires_at: new Date(Date.now() + 120 * 1000).toISOString(),
    });
    if (inserted.error) return json(503, { success: false, error: { code: "CHALLENGE_UNAVAILABLE" } });
    return json(200, { success: true, challenge_id: challengeId, nonce });
  } catch {
    return json(400, { success: false, error: { code: "INVALID_REQUEST" } });
  }
});
