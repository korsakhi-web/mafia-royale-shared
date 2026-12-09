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

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") {
    return json(405, { success: false, error: { code: "METHOD_NOT_ALLOWED" } });
  }

  const authorization = request.headers.get("Authorization");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!authorization || !supabaseUrl || !anonKey || !serviceRoleKey) {
    return json(401, { success: false, error: { code: "SESSION_EXPIRED" } });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json(400, { success: false, error: { code: "INVALID_REQUEST" } });
  }
  if (body.confirmation !== "DELETE_ACCOUNT") {
    return json(400, { success: false, error: { code: "CONFIRMATION_REQUIRED" } });
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const identity = await userClient.auth.getUser();
  if (identity.error || !identity.data.user) {
    return json(401, { success: false, error: { code: "SESSION_EXPIRED" } });
  }

  // The target ID is derived only from the verified bearer token. The client
  // cannot nominate another account. registered_devices uses ON DELETE SET NULL,
  // so the install becomes eligible again only after this deletion commits.
  const deletion = await admin.auth.admin.deleteUser(identity.data.user.id);
  if (deletion.error) {
    return json(500, {
      success: false,
      error: { code: "ACCOUNT_DELETE_FAILED", message: "حذف حساب انجام نشد. مالکیت دستگاه حفظ شده است." },
    });
  }

  return json(200, {
    success: true,
    account_deleted: true,
    device_registration_released: true,
  });
});
