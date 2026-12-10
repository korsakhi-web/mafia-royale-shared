namespace MafiaRoyale {
  export namespace Identity {
    var hmacKey: string = "";

    export function configureRuntime(env: { [key: string]: string } | any): void {
      var runtimeEnv = env && (env as any).runtime ? (env as any).runtime.env : env;
      if (Array.isArray(runtimeEnv)) {
        for (var i = 0; i < runtimeEnv.length; i++) {
          var entry = runtimeEnv[i];
          if (typeof entry !== "string") continue;
          var sep = entry.indexOf("=");
          if (sep > 0 && entry.substring(0, sep) === "NAKAMA_AUTH_HMAC_SECRET") {
            hmacKey = entry.substring(sep + 1).trim();
          }
        }
      } else if (runtimeEnv && typeof runtimeEnv === "object") {
        var direct = (runtimeEnv as any)["NAKAMA_AUTH_HMAC_SECRET"];
        if (typeof direct === "string") hmacKey = direct;
      }
    }

    function constantTimeEquals(a: string, b: string): boolean {
      if (a.length !== b.length) return false;
      var diff: number = 0;
      for (var i = 0; i < a.length; i++) {
        diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
      }
      return diff === 0;
    }

    function hex(bytes: Uint8Array): string {
      var out = "";
      for (var i = 0; i < bytes.length; i++) {
        out += ("0" + bytes[i].toString(16)).slice(-2);
      }
      return out;
    }

    function hmac(message: string): string {
      return hex(nkHmacSha256(hmacKey, message));
    }

    // Provided by the Nakama Go runtime through the JS VM host.
    declare function nkHmacSha256(key: string, message: string): Uint8Array;

    export function isConfigured(): boolean {
      return hmacKey.length > 0;
    }

    export type Assertion = {
      user_id: string;
      nonce: string;
      issued_at: number;
      expires_at: number;
      signature: string;
    };

    // Parse and verify the assertion canonical payload. Returns null when the
    // assertion is structurally invalid or the signature does not match.
    export function verifyAssertion(payload: string): Assertion | null {
      if (!isConfigured()) return null;
      var data: any;
      try {
        data = JSON.parse(payload);
      } catch (e) {
        return null;
      }
      if (
        typeof data !== "object" || data === null ||
        typeof data.user_id !== "string" || data.user_id.length === 0 ||
        typeof data.nonce !== "string" || data.nonce.length === 0 ||
        typeof data.issued_at !== "number" ||
        typeof data.expires_at !== "number" ||
        typeof data.signature !== "string" || data.signature.length === 0
      ) {
        return null;
      }
      var canonical = JSON.stringify([
        "mafia-royale-nakama-assertion-v1",
        data.user_id,
        data.nonce,
        data.issued_at,
        data.expires_at
      ]);
      var expected = hmac(canonical);
      if (!constantTimeEquals(expected, data.signature)) {
        return null;
      }
      return data as Assertion;
    }
  }
}
