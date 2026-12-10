import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// Retry budget per invocation. The saga is resumable: each call resumes from
// the stored stage with the SAME operation id.
const MAX_STAGE_ATTEMPTS = 3;

type DeletionOp = {
  operation_id: string;
  status: string;
  stage: string;
};

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function errorResponse(status: number, code: string, message: string): Response {
  return json(status, { success: false, error: { code, message } });
}

function rpcObject(value: unknown): Record<string, unknown> {
  if (Array.isArray(value)) return (value[0] ?? {}) as Record<string, unknown>;
  if (value && typeof value === "object") return value as Record<string, unknown>;
  return {};
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") {
    return errorResponse(405, "METHOD_NOT_ALLOWED", "درخواست معتبر نیست.");
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const nakamaHttpUrl = Deno.env.get("NAKAMA_HTTP_URL");
  const nakamaServerKey = Deno.env.get("NAKAMA_SERVER_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey || !nakamaHttpUrl || !nakamaServerKey) {
    return errorResponse(500, "SERVER_CONFIGURATION_ERROR", "سرویس حذف حساب موقتاً در دسترس نیست.");
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return errorResponse(400, "INVALID_REQUEST", "درخواست حذف حساب معتبر نیست.");
  }
  if (body.confirmation !== "DELETE_ACCOUNT") {
    return errorResponse(400, "CONFIRMATION_REQUIRED", "برای حذف حساب، تأیید صریح لازم است.");
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: request.headers.get("Authorization") ?? "" } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    // 1. The target is derived only from the verified bearer token.
    const identity = await userClient.auth.getUser();
    if (identity.error || !identity.data.user) {
      return errorResponse(401, "SESSION_EXPIRED", "نشست شما منقضی شده است.");
    }
    const userId = identity.data.user.id;

    // 2-3. Start or resume the saga under the shared per-user lock. While the
    // operation is active, account_status_check blocks fresh logins and new
    // mapping completions.
    const started = await admin.rpc("deletion_start", { p_supabase_user_id: userId });
    if (started.error) {
      return errorResponse(503, "SAGA_UNAVAILABLE", "حذف حساب اکنون امکان‌پذیر نیست. کمی بعد تلاش کنید.");
    }
    const saga = rpcObject(started.data);
    if (saga.status === "error") {
      const code = String(saga.code ?? "SAGA_BLOCKED");
      if (code === "IDENTITY_MAPPING_PENDING") {
        return errorResponse(409, code, "شناسه بازی شما هنوز کامل ثبت نشده است. وارد بازی شوید و دوباره تلاش کنید.");
      }
      return errorResponse(409, code, "حذف حساب اکنون امکان‌پذیر نیست. با پشتیبانی تماس بگیرید.");
    }
    if (!isString(saga.operation_id)) {
      return errorResponse(503, "SAGA_UNAVAILABLE", "حذف حساب اکنون امکان‌پذیر نیست. کمی بعد تلاش کنید.");
    }
    const operationId = saga.operation_id;

    // Step 4: tear down the Nakama identity through the server-to-server
    // path. The Nakama ID comes from the saga row (server-side mapping), never
    // from the client body.
    const current = await admin.rpc("deletion_get", { p_supabase_user_id: userId });
    const state = rpcObject(current.data);
    const opStatus = isString(state.status) ? state.status : "pending";
    const opStage = isString(state.stage) ? state.stage : "started";
    const retries = typeof state.retry_count === "number" ? state.retry_count : 0;
    if (retries >= MAX_STAGE_ATTEMPTS && opStatus !== "completed") {
      return errorResponse(503, "SAGA_RETRY_LIMIT", "حذف حساب به reviewers ارجاع داده شد. بعداً تلاش کنید.");
    }

    if (!["nakama_deleted", "auth_deleted", "completed"].includes(opStatus)) {
      const nakamaId = isString(state.nakama_id)
        ? state.nakama_id
        : (rpcObject(await admin.rpc("account_status_check", { p_supabase_user_id: userId })).nakama_id);
      if (!isString(nakamaId)) {
        await admin.rpc("deletion_stage_update", {
          p_operation_id: operationId,
          p_supabase_user_id: userId,
          p_status: "failed",
          p_stage: "nakama_teardown",
          p_error_code: "NAKAMA_ID_MISSING",
        });
        return errorResponse(409, "IDENTITY_MAPPING_UNKNOWN", "شناسه بازی قابل تأیید نیست. با پشتیبانی تماس بگیرید.");
      }

      const teardown = await fetch(`${nakamaHttpUrl}/v2/account/authenticate/delete`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${nakamaServerKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ user_id: nakamaId }),
      });
      if (!teardown.ok && teardown.status !== 404) {
        await admin.rpc("deletion_stage_update", {
          p_operation_id: operationId,
          p_supabase_user_id: userId,
          p_status: "nakama_teardown",
          p_stage: "nakama_teardown",
          p_error_code: `NAKAMA_HTTP_${teardown.status}`,
        });
        return errorResponse(503, "NAKAMA_TEARDOWN_PENDING", "حذف حساب در حال انجام است. بعداً وضعیت را بررسی کنید.");
      }
      const advanced = await admin.rpc("deletion_stage_update", {
        p_operation_id: operationId,
        p_supabase_user_id: userId,
        p_status: "nakama_deleted",
        p_stage: "nakama_deleted",
      });
      if (advanced.error || rpcObject(advanced.data).status !== "nakama_deleted") {
        return errorResponse(503, "SAGA_UNAVAILABLE", "حذف حساب در حال بازیابی است. بعداً وضعیت را بررسی کنید.");
      }
    }

    // Step 5: delete the Supabase Auth user. The database trigger completes
    // the saga when this commits. registered_devices uses ON DELETE SET NULL,
    // so the install becomes eligible again only after deletion commits.
    const deletion = await admin.auth.admin.deleteUser(userId);
    if (deletion.error) {
      await admin.rpc("deletion_stage_update", {
        p_operation_id: operationId,
        p_supabase_user_id: userId,
        p_status: "auth_deleted",
        p_stage: "auth_deletion",
        p_error_code: "SUPABASE_DELETE_FAILED",
      });
      return errorResponse(500, "ACCOUNT_DELETE_FAILED", "حذف حساب انجام نشد. وضعیت حفظ شده و قابل تلاش مجدد است.");
    }

    return json(200, { success: true, account_deleted: true });
  } catch {
    // No tokens, identifiers, or secrets in logs.
    return errorResponse(500, "SERVER_ERROR", "حذف حساب اکنون انجام نشد. بعداً تلاش کنید.");
  }
});
