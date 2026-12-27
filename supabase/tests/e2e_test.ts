// LOCAL end-to-end: real handlers + real deps.ts -> PostgREST -> migrated Postgres.
// A tiny gateway stands in for the Supabase API gateway and Auth. See run_local.sh.
import * as h from "../functions/_shared/handlers.ts";
import { createDeps } from "../functions/_shared/deps.ts";

const ADMIN = "00000000-0000-0000-0000-0000000000e2";
const SECRET = "local-test-secret-at-least-32-characters!!";

async function serviceJwt() {
  const enc = (v: unknown) =>
    btoa(JSON.stringify(v)).replaceAll("=", "").replaceAll("+", "-").replaceAll("/", "_");
  const data = `${enc({ alg: "HS256", typ: "JWT" })}.${enc({ role: "service_role" })}`;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(SECRET),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data)));
  return `${data}.${btoa(String.fromCharCode(...sig)).replaceAll("=", "").replaceAll("+", "-").replaceAll("/", "_")}`;
}

Deno.test("pair -> heartbeat -> presence -> revoke over HTTP", async () => {
  const jwt = await serviceJwt();
  const gateway = Deno.serve({ port: 54999, onListen() {} }, (req) => {
    const url = new URL(req.url);
    if (url.pathname === "/auth/v1/user") {
      return req.headers.get("authorization") === "Bearer admin-session"
        ? Response.json({ id: ADMIN })
        : new Response("no", { status: 401 });
    }
    return fetch("http://127.0.0.1:54998" + url.pathname.replace("/rest/v1", ""), {
      method: req.method, headers: req.headers, body: req.body,
    });
  });
  Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54999");
  Deno.env.delete("SUPABASE_SECRET_KEYS");
  Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", jwt);
  const deps = createDeps();

  const send = async (fn: (r: Request) => Promise<Response>, body: unknown, token?: string) => {
    const res = await fn(new Request("http://x", {
      method: "POST",
      headers: token ? { authorization: `Bearer ${token}` } : {},
      body: JSON.stringify(body),
    }));
    return { status: res.status, ...(await res.json()) };
  };
  const ok = (v: boolean, label: string) => { if (!v) throw new Error(label); };

  try {
    const employee_id = Deno.env.get("E2E_EMPLOYEE_ID")!;
    const code = await send(h.createPairingCode(deps), { employee_id }, "admin-session");
    ok(code.status === 200, "create code " + JSON.stringify(code));
    const pair = await send(h.pairDevice(deps), { code: code.code, device_name: "e2e" });
    ok(pair.status === 200, "pair " + JSON.stringify(pair));
    const reuse = await send(h.pairDevice(deps), { code: code.code });
    ok(reuse.error === "INVALID_OR_EXPIRED_CODE", "reuse");
    const base = () => ({ device_id: pair.device_id, detected_at: new Date().toISOString() });
    const beat = await send(h.heartbeat(deps), { ...base(), status: "working" }, pair.device_token);
    ok(beat.status === 200, "heartbeat " + JSON.stringify(beat));
    await new Promise((r) => setTimeout(r, 5));
    const gone = await send(h.presence(deps), { ...base(), event: "no_eligible_tab" }, pair.device_token);
    ok(gone.status === 200, "presence " + JSON.stringify(gone));
    const rev = await send(h.revokeDevice(deps), { device_id: pair.device_id }, pair.device_token);
    ok(rev.status === 200, "revoke " + JSON.stringify(rev));
    const after = await send(h.heartbeat(deps), { ...base(), status: "idle" }, pair.device_token);
    ok(after.error === "DEVICE_REVOKED", "after revoke " + JSON.stringify(after));
  } finally {
    await gateway.shutdown();
  }
});
