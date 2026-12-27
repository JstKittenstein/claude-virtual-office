import type { Deps } from "./handlers.ts";

function required(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

/** New projects expose SUPABASE_SECRET_KEYS; older ones only the legacy service_role JWT. */
function secretKey(): string {
  const dictionary = Deno.env.get("SUPABASE_SECRET_KEYS");
  const key = dictionary ? JSON.parse(dictionary).default : undefined;
  return key ?? required("SUPABASE_SERVICE_ROLE_KEY");
}

export function createDeps(): Deps {
  const url = required("SUPABASE_URL");
  const key = secretKey();
  // sb_secret_ keys go in `apikey` only; legacy JWT keys also need Authorization.
  const serverHeaders: Record<string, string> = key.startsWith("sb_")
    ? { apikey: key }
    : { apikey: key, Authorization: `Bearer ${key}` };

  return {
    allowedOrigin: Deno.env.get("ALLOWED_ORIGIN") || "*",
    async rpc(fn, args) {
      const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
        method: "POST",
        headers: { ...serverHeaders, "Content-Type": "application/json" },
        body: JSON.stringify(args),
        signal: AbortSignal.timeout(8_000),
      });
      if (!res.ok) {
        await res.body?.cancel();
        throw new Error(`rpc ${fn} failed with ${res.status}`);
      }
      return await res.json();
    },
    async getUserId(accessToken) {
      const res = await fetch(`${url}/auth/v1/user`, {
        headers: { apikey: key, Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(8_000),
      });
      if (res.status === 401 || res.status === 403) {
        await res.body?.cancel();
        return null;
      }
      if (!res.ok) {
        await res.body?.cancel();
        throw new Error(`auth lookup failed with ${res.status}`);
      }
      return (await res.json()).id ?? null;
    },
  };
}
