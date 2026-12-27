import { test } from "node:test";
import assert from "node:assert/strict";
import { createMonitor, type Area } from "../src/monitor.ts";
import type { TabState } from "../src/detect.ts";

function memory(): Area & { data: Record<string, unknown> } {
  const data: Record<string, unknown> = {};
  return { data,
    get: async (k) => (k in data ? { [k]: structuredClone(data[k]) } : {}),
    set: async (v) => { Object.assign(data, structuredClone(v)); },
    remove: async (k) => { delete data[k]; } };
}
const json = (status: number, body: object) => new Response(JSON.stringify(body), { status });
const ok = { success: true, server_time: "", next_heartbeat_ms: 15000 };
const paired = { success: true, device_id: "d1", device_token: "cvo_dev_secret", heartbeat_interval_ms: 15000,
  employee: { id: "e1", name: "Sari", desk_number: 3 } };
const input = { apiBase: "https://x.supabase.co", code: "abcd-2345", deviceName: " PC " };

function setup() {
  const world = { tabs: [] as TabState[], at: 1_000_000, calls: [] as { path: string; body: any; auth?: string }[],
    reply: (path: string): Response | Promise<Response> => json(200, path === "pair-device" ? paired : ok) };
  const local = memory(), session = memory();
  const fetcher = (async (url: any, init: any) => {
    const path = String(url).split("/").at(-1)!;
    world.calls.push({ path, body: JSON.parse(init.body), auth: init.headers.Authorization });
    return world.reply(path);
  }) as typeof fetch;
  /** Instance baru dengan storage sama = service worker yang baru bangun. */
  const boot = () => createMonitor({ local, session, fetcher, now: () => world.at, observeTabs: async () => world.tabs });
  const paths = () => world.calls.map((c) => c.path);
  return { world, local, session, boot, paths };
}
async function online(tabs: TabState[] = ["idle"]) {
  const s = setup(), m = s.boot();
  s.world.tabs = tabs;
  await m.pair(input);
  await m.tick();
  s.world.calls.length = 0;
  return { ...s, m };
}
const later = async (s: ReturnType<typeof setup>, m: ReturnType<ReturnType<typeof setup>["boot"]>, ms: number) => {
  s.world.at += ms; await m.tick();
};

test("pairing: request sesuai kontrak, simpan device, token tidak keluar lewat status", async () => {
  const s = setup(), m = s.boot();
  assert.deepEqual(await m.pair(input), { ok: true });
  assert.deepEqual(s.world.calls[0], { path: "pair-device", body: { code: "ABCD2345", device_name: "PC" }, auth: undefined });
  const st = await m.status();
  assert.equal(st.device?.employee.name, "Sari");
  assert.ok(!JSON.stringify(st).includes("secret"));
  assert.deepEqual(await m.pair(input), { ok: false, error: "ALREADY_PAIRED" });
});
test("pairing: kode salah/kedaluwarsa/terpakai, format, jaringan; tidak menyimpan apa pun", async () => {
  const s = setup(), m = s.boot();
  s.world.reply = () => json(400, { success: false, error: "INVALID_OR_EXPIRED_CODE" });
  assert.deepEqual(await m.pair(input), { ok: false, error: "INVALID_OR_EXPIRED_CODE" });
  assert.deepEqual(await m.pair({ ...input, code: "ABC" }), { ok: false, error: "BAD_CODE_FORMAT" });
  assert.equal(s.world.calls.length, 1);
  s.world.reply = () => { throw new TypeError("down"); };
  assert.deepEqual(await m.pair(input), { ok: false, error: "NETWORK" });
  assert.equal(s.local.data.credential, undefined);
});
test("pairing: submit ganda hanya satu request", async () => {
  const s = setup(), m = s.boot();
  const [a, b] = await Promise.all([m.pair(input), m.pair(input)]);
  assert.deepEqual([a.ok, b.ok], [true, false]);
  assert.equal(s.paths().filter((p) => p === "pair-device").length, 1);
});
test("presence: hanya setelah tab eligible TERAKHIR hilang, sekali, lalu reconnect", async () => {
  const s = await online(["idle", "idle"]);
  s.world.tabs = ["idle"]; await later(s, s.m, 3000);
  assert.deepEqual(s.paths(), []);
  s.world.tabs = []; await later(s, s.m, 1000);
  assert.deepEqual(s.paths(), [], "masih masa tenggang");
  await later(s, s.m, 2100);
  assert.deepEqual(s.paths(), ["presence"]);
  assert.deepEqual(Object.keys(s.world.calls[0]!.body), ["device_id", "event", "detected_at"]);
  await later(s, s.m, 3000);
  assert.equal(s.world.calls.length, 1);
  s.world.tabs = ["idle"]; await later(s, s.m, 1000);
  assert.deepEqual(s.paths(), ["presence", "heartbeat"]);
});
test("presence: tab tak terbaca (unknown) tidak dianggap tertutup", async () => {
  const s = await online();
  s.world.tabs = ["unknown"]; await later(s, s.m, 30_000);
  assert.deepEqual(s.paths(), []);
});
test("presence: tidak dikirim kalau belum pernah online atau server sudah timeout", async () => {
  const fresh = setup(), m = fresh.boot();
  await m.pair(input); await later(fresh, m, 5000);
  assert.deepEqual(fresh.paths(), ["pair-device"]);
  const s = await online();
  s.world.tabs = []; await later(s, s.m, 61_000);
  assert.deepEqual(s.paths(), []);
});
test("presence: gagal lalu diulang dengan backoff; tab kembali membatalkan", async () => {
  const s = await online();
  s.world.reply = () => json(500, { success: false, error: "INTERNAL_ERROR" });
  s.world.tabs = []; await later(s, s.m, 100); await later(s, s.m, 2000);
  await later(s, s.m, 500);
  assert.equal(s.world.calls.length, 1);
  await later(s, s.m, 2000);
  assert.deepEqual(s.paths(), ["presence", "presence"]);
  s.world.reply = () => json(200, ok); s.world.tabs = ["working"]; await later(s, s.m, 5000);
  assert.equal(s.world.calls.at(-1)!.path, "heartbeat");
});
test("worker restart: state di storage, presence tetap terkirim, tidak ada duplikat", async () => {
  const s = await online();
  await later(s, s.boot(), 3000);
  assert.deepEqual(s.paths(), [], "belum jatuh tempo");
  s.world.tabs = []; await later(s, s.boot(), 3000); await later(s, s.boot(), 3000);
  assert.deepEqual(s.paths(), ["presence"]);
});
test("event beruntun dan request lambat tidak menghasilkan request ganda", async () => {
  const s = await online();
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  s.world.reply = async () => { await gate; return json(200, ok); };
  s.world.at += 16_000;
  const ticks = [s.m.tick(), s.m.tick(), s.m.tick()];
  release(); await Promise.all(ticks);
  assert.deepEqual(s.paths(), ["heartbeat"]);
});
test("revoke dari server (heartbeat dan presence) menghapus credential dan minta pair ulang", async () => {
  for (const [code, error, tabs] of [[403, "DEVICE_REVOKED", ["idle"]], [401, "UNAUTHORIZED", []]] as const) {
    const s = await online();
    s.world.reply = () => json(code, { success: false, error });
    s.world.tabs = [...tabs]; await later(s, s.m, 16_000); await later(s, s.m, 3000);
    const st = await s.m.status();
    assert.deepEqual([st.paired, st.notice, s.local.data.device], [false, "revoked", undefined]);
    const n = s.world.calls.length;
    await later(s, s.m, 20_000);
    assert.equal(s.world.calls.length, n);
  }
});
test("401 tanpa kode kontrak (gateway) tidak menghapus credential", async () => {
  const s = await online();
  s.world.reply = () => json(401, { code: 401, message: "Invalid JWT" });
  await later(s, s.m, 16_000);
  const st = await s.m.status();
  assert.deepEqual([st.paired, st.link.connection], [true, "retrying"]);
});
test("cabut di server: hapus lokal hanya kalau server memastikan", async () => {
  const s = await online();
  s.world.reply = () => json(500, { success: false, error: "INTERNAL_ERROR" });
  assert.deepEqual(await s.m.revoke(), { ok: false, error: "INTERNAL_ERROR" });
  assert.equal((await s.m.status()).paired, true);
  s.world.reply = () => json(200, { success: true });
  assert.deepEqual(await s.m.revoke(), { ok: true });
  assert.deepEqual(s.world.calls.at(-1), { path: "revoke-device", body: { device_id: "d1" }, auth: "Bearer cvo_dev_secret" });
  const st = await s.m.status();
  assert.deepEqual([st.paired, st.notice], [false, null]);
});
test("hapus lokal tidak memanggil server", async () => {
  const s = await online();
  await s.m.disconnectLocal();
  assert.deepEqual(s.paths(), []);
  assert.equal((await s.m.status()).paired, false);
});
