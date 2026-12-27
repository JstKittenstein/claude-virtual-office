// deno test supabase/tests/handlers_test.ts  (no network, no dependencies)
import * as h from "../functions/_shared/handlers.ts";

function eq(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

function fake(result: Record<string, unknown> = { ok: true }) {
  const calls: [string, Record<string, unknown>][] = [];
  const deps: h.Deps = {
    allowedOrigin: "*",
    rpc: (fn, args) => (calls.push([fn, args]), Promise.resolve(result)),
    getUserId: (t) => Promise.resolve(t === "admin-jwt" ? "admin-id" : null),
  };
  return { deps, calls };
}

const post = (body: unknown, token?: string) =>
  new Request("http://x", {
    method: "POST",
    headers: token ? { authorization: `Bearer ${token}` } : {},
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

const id = "11111111-1111-4111-8111-111111111111";
const beat = { device_id: id, status: "idle", detected_at: "2026-12-27T10:00:00.000Z" };

async function expect(res: Response, status: number, error?: string) {
  const body = await res.json();
  eq([res.status, body.error], [status, error]);
  return body;
}

Deno.test("heartbeat hashes the token and returns the interval", async () => {
  const { deps, calls } = fake();
  const token = h.newDeviceToken();
  const body = await expect(await h.heartbeat(deps)(post(beat, token)), 200);
  eq(body.next_heartbeat_ms, 15000);
  eq(calls[0][1].p_token_hash, await h.sha256Hex(token));
});

Deno.test("heartbeat rejects bad auth and bad input without touching the DB", async () => {
  const { deps, calls } = fake();
  const fn = h.heartbeat(deps);
  const token = h.newDeviceToken();
  await expect(await fn(post(beat)), 401, "UNAUTHORIZED");
  await expect(await fn(post(beat, "admin-jwt")), 401, "UNAUTHORIZED");
  for (const bad of [
    "not json", [], { ...beat, status: "offline" }, { ...beat, device_id: "1" },
    { ...beat, detected_at: "yesterday" }, { ...beat, employee_id: id },
    { ...beat, prompt: "secret" }, "x".repeat(3000),
  ]) await expect(await fn(post(bad, token)), 400, "INVALID_REQUEST");
  eq(calls.length, 0);
});

Deno.test("database errors map to HTTP codes and internals are hidden", async () => {
  const token = h.newDeviceToken();
  await expect(await h.heartbeat(fake({ error: "DEVICE_REVOKED" }).deps)(post(beat, token)), 403, "DEVICE_REVOKED");
  const { deps } = fake();
  deps.rpc = () => Promise.reject(new Error("db password leaked here"));
  const original = console.error;
  console.error = () => {};
  try {
    await expect(await h.heartbeat(deps)(post(beat, token)), 500, "INTERNAL_ERROR");
  } finally {
    console.error = original;
  }
});

Deno.test("pairing normalizes the code and returns the token once", async () => {
  const { deps, calls } = fake({ ok: true, device_id: id, employee: {} });
  const body = await expect(await h.pairDevice(deps)(post({ code: "abcd-2345" })), 200);
  eq(calls[0][1].p_code_hash, await h.sha256Hex("ABCD2345"));
  eq(calls[0][1].p_token_hash, await h.sha256Hex(body.device_token));
  await expect(await h.pairDevice(deps)(post({ code: "ABC" })), 400, "INVALID_REQUEST");
});

Deno.test("pairing code creation requires a signed-in user", async () => {
  const { deps } = fake({ ok: true, expires_at: "later" });
  const fn = h.createPairingCode(deps);
  await expect(await fn(post({ employee_id: id })), 401, "UNAUTHORIZED");
  await expect(await fn(post({ employee_id: id }, "forged")), 401, "UNAUTHORIZED");
  const body = await expect(await fn(post({ employee_id: id }, "admin-jwt")), 200);
  eq(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/.test(body.code), true);
});

Deno.test("revoke picks admin or self authentication", async () => {
  const { deps, calls } = fake();
  const fn = h.revokeDevice(deps);
  await expect(await fn(post({ device_id: id }, "admin-jwt")), 200);
  await expect(await fn(post({ device_id: id }, h.newDeviceToken())), 200);
  eq([calls[0][1].p_admin_id, calls[0][1].p_token_hash], ["admin-id", null]);
  eq([calls[1][1].p_admin_id, typeof calls[1][1].p_token_hash], [null, "string"]);
});

Deno.test("presence, CORS preflight and method check", async () => {
  const { deps, calls } = fake();
  const event = { device_id: id, event: "no_eligible_tab", detected_at: beat.detected_at };
  await expect(await h.presence(deps)(post(event, h.newDeviceToken())), 200);
  eq(calls[0][0], "record_no_eligible_tab");
  eq((await h.presence(deps)(new Request("http://x", { method: "OPTIONS" }))).status, 204);
  await expect(await h.presence(deps)(new Request("http://x")), 405, "METHOD_NOT_ALLOWED");
});
