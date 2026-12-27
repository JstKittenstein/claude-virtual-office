import { test } from "node:test";
import assert from "node:assert/strict";
import { detectState, isEligibleUrl } from "../src/detect.ts";
import { aggregate, stabilize } from "../src/aggregate.ts";
import { backoffMs, initialLink, parseApiBase, tickHeartbeat, type Link } from "../src/heartbeat.ts";
import { SELECTORS } from "../src/selectors.ts";

const dom = (present: string[]) => ({ querySelectorAll: (s: string) => (present.includes(s) ? [{}] : []) });
const composer = SELECTORS.composer[0]!, stop = SELECTORS.generating[0]!;
const cred = { apiBase: "https://x.supabase.co", deviceId: "d1", deviceToken: "t1" };
const okFetch = (calls: any[] = []) => (async (url: any, init: any) => {
  calls.push({ url, init });
  return new Response(JSON.stringify({ success: true, server_time: "", next_heartbeat_ms: 15000 }));
}) as typeof fetch;
const status = (code: number, headers = {}, body = "") => (async () => new Response(body, { status: code, headers })) as typeof fetch;

test("deteksi: stop=working, composer=idle, kosong/tersembunyi=unknown", () => {
  assert.equal(detectState(dom([composer, stop]), () => true), "working");
  assert.equal(detectState(dom([composer]), () => true), "idle");
  assert.equal(detectState(dom([]), () => true), "unknown");
  assert.equal(detectState(dom([composer, stop]), () => false), "unknown");
});
test("URL eligible: chat saja", () => {
  for (const p of ["/", "/new", "/chat/abc", "/project/abc"]) assert.ok(isEligibleUrl("https://claude.ai" + p), p);
  for (const u of ["https://claude.ai/code", "https://claude.ai/code/x", "https://claude.ai/settings",
    "https://claude.ai/login", "https://claude.ai.evil.com/chat/1", "http://claude.ai/chat/1", undefined])
    assert.ok(!isEligibleUrl(u), String(u));
});
test("agregasi multi-tab", () => {
  assert.equal(aggregate(["idle", "working", "unknown"]), "working");
  assert.equal(aggregate(["idle", "unknown"]), "unknown");
  assert.equal(aggregate(["idle", "idle"]), "idle");
  assert.equal(aggregate([]), "no_tab");
});
test("working->idle butuh dua probe", () => {
  let s = stabilize({ current: "working", idleStreak: 0 }, "idle");
  assert.equal(s.current, "working");
  s = stabilize(s, "idle");
  assert.equal(s.current, "idle");
});
test("heartbeat sesuai kontrak, interval 15 dtk, transisi langsung", async () => {
  const calls: any[] = [];
  let l = await tickHeartbeat(cred, initialLink(), "idle", 100_000, okFetch(calls));
  assert.equal(calls[0].url, "https://x.supabase.co/functions/v1/heartbeat");
  assert.equal(calls[0].init.headers.Authorization, "Bearer t1");
  assert.deepEqual(Object.keys(JSON.parse(calls[0].init.body)), ["device_id", "status", "detected_at"]);
  l = await tickHeartbeat(cred, l, "idle", 103_000, okFetch(calls));
  assert.equal(calls.length, 1);
  l = await tickHeartbeat(cred, l, "working", 106_000, okFetch(calls));
  assert.equal(calls.length, 2);
  await tickHeartbeat(cred, l, "working", 121_000, okFetch(calls));
  assert.equal(calls.length, 3);
});
test("unknown dan no_tab tidak mengirim apa pun", async () => {
  const calls: any[] = [];
  for (const s of ["unknown", "no_tab"] as const) await tickHeartbeat(cred, initialLink(), s, 1e6, okFetch(calls));
  assert.equal(calls.length, 0);
});
test("retry: backoff maks 30 dtk, lalu pulih", async () => {
  assert.deepEqual([1, 2, 3, 4, 5, 9].map(backoffMs), [2000, 4000, 8000, 16000, 30000, 30000]);
  const down = (async () => { throw new TypeError("offline"); }) as typeof fetch;
  let l: Link = await tickHeartbeat(cred, initialLink(), "idle", 100_000, down);
  assert.equal(l.connection, "retrying");
  assert.equal(await tickHeartbeat(cred, l, "working", 101_000, okFetch()), l);
  l = await tickHeartbeat(cred, l, "idle", 102_000, okFetch());
  assert.equal(l.connection, "ok");
  assert.equal(l.failures, 0);
});
test("429 hormati Retry-After; 401 berhenti permanen", async () => {
  const limited = await tickHeartbeat(cred, initialLink(), "idle", 100_000, status(429, { "Retry-After": "45" }));
  assert.equal(limited.nextAllowedAt, 145_000);
  const denied = await tickHeartbeat(cred, initialLink(), "idle", 100_000,
    status(401, {}, '{"success":false,"error":"UNAUTHORIZED"}'));
  assert.equal(denied.connection, "revoked");
  assert.equal(await tickHeartbeat(cred, denied, "working", 9e9, okFetch()), denied);
});
test("token hanya ke supabase.co https atau localhost", () => {
  assert.equal(parseApiBase("https://abc.supabase.co/x"), "https://abc.supabase.co");
  assert.equal(parseApiBase("http://127.0.0.1:54321"), "http://127.0.0.1:54321");
  for (const u of ["http://abc.supabase.co", "https://evil.com", "https://supabase.co.evil.com", "nope"])
    assert.equal(parseApiBase(u), null, u);
});
