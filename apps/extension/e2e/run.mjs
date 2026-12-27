// E2E di Chromium dengan halaman claude.ai TIRUAN. Secara default backend juga TIRUAN;
// e2e/backend.sh menjalankan skenario yang sama terhadap handler + SQL asli di PostgreSQL lokal.
// Membuktikan alur extension, BUKAN kecocokan selector dengan Claude Web asli.
import { chromium } from "playwright";
import { createServer } from "node:http";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { mockBackend } from "./mock.mjs";

const dist = fileURLToPath(new URL("../dist", import.meta.url));
const backend = process.env.CVO_BACKEND === "real"
  ? await (await import("./real.ts")).realBackend() : mockBackend();
const calls = [];
const server = createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "authorization,content-type");
  if (req.method === "OPTIONS") return res.writeHead(204).end();
  let body = ""; req.on("data", (c) => (body += c)); req.on("end", async () => {
    const path = req.url.split("/").at(-1);
    const out = await backend.handle(path, req.headers.authorization, body);
    calls.push({ path, body: JSON.parse(body), status: out.status });
    res.writeHead(out.status, { "Content-Type": "application/json" }); res.end(out.body);
  });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const api = `http://127.0.0.1:${server.address().port}`;

const ctx = await chromium.launchPersistentContext(await mkdtemp(join(tmpdir(), "cvo-")), {
  channel: "chromium", executablePath: process.env.CHROMIUM_PATH || undefined,
  args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
});
await ctx.route("https://claude.ai/**", (r) => r.fulfill({ contentType: "text/html",
  body: '<fieldset><div data-testid="chat-input" contenteditable="true">RAHASIA-PROMPT</div><div id="slot"></div></fieldset>' }));
const sw = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent("serviceworker"));
const id = sw.url().split("/")[2];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(label, fn, ms = 25_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn()) return console.log("PASS", label); await sleep(250); }
  throw new Error("FAIL " + label);
}
let popup;
async function openPopup() {
  popup = await ctx.newPage();
  await popup.goto(`chrome-extension://${id}/popup.html`);
}
const state = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: "status" }));
const text = (sel) => popup.textContent(sel);
async function pairViaPopup(code) {
  await popup.evaluate(() => (document.querySelector("#pair details").open = true));
  await popup.fill("#server", api);
  await popup.fill("#code", code);
  await popup.click("#pairBtn");
  await until(`pairing selesai (${code.slice(0, 2)}..)`, async () => (await text("#pairMsg")) !== "Memproses…");
}
const tab = async (path) => { const p = await ctx.newPage(); await p.goto("https://claude.ai" + path); return p; };
const gen = (page, on) => page.evaluate((on) => { document.querySelector("#slot").innerHTML = on ? '<button aria-label="Stop response">x</button>' : ""; }, on);
const beats = () => calls.filter((c) => c.path === "heartbeat");
const presences = () => calls.filter((c) => c.path === "presence");
const lastStatus = () => beats().at(-1)?.body.status;
const serverIs = async (s) => (await backend.status()) === s;
const cdp = await ctx.browser()?.newBrowserCDPSession() ?? await ctx.newCDPSession(ctx.pages()[0]);
const workers = async () => (await cdp.send("Target.getTargets")).targetInfos
  .filter((t) => t.type === "service_worker" && t.url.includes(id));
async function killWorker() {
  for (const w of await workers()) await cdp.send("Target.closeTarget", { targetId: w.targetId });
  await until("service worker benar-benar berhenti", async () => (await workers()).length === 0, 5000);
}

try {
  await openPopup();
  await pairViaPopup("ZZZZ-ZZZZ");
  assert.match(await text("#pairMsg"), /salah, kedaluwarsa/); console.log("PASS kode tidak valid ditolak");
  await pairViaPopup(await backend.expiredCode());
  assert.match(await text("#pairMsg"), /salah, kedaluwarsa/); console.log("PASS kode kedaluwarsa ditolak");
  const code = await backend.newCode();
  await pairViaPopup(code);
  await until("popup menampilkan karyawan dan meja", async () =>
    (await text("#employee")) === backend.employee.name && (await text("#desk")) === String(backend.employee.desk_number));
  await popup.click("#disconnect");
  await until("hapus lokal saja", async () => !(await state()).paired);
  await pairViaPopup(code);
  assert.match(await text("#pairMsg"), /sudah dipakai/); console.log("PASS kode bekas ditolak");
  await pairViaPopup(await backend.newCode());

  const a = await tab("/chat/a");
  await until("tab tersedia -> heartbeat idle", () => lastStatus() === "idle");
  const b = await tab("/new");
  await gen(b, true);
  await until("satu dari dua tab generating -> working", async () => lastStatus() === "working" && (await serverIs("working")));
  await gen(b, false);
  await until("generation selesai -> idle", () => lastStatus() === "idle");
  await b.close(); await sleep(6000);
  assert.equal(presences().length, 0); console.log("PASS satu tab masih terbuka: tidak ada event offline");
  await a.close();
  await until("tab terakhir ditutup -> satu presence, server offline",
    async () => presences().length === 1 && presences()[0].status === 200 && (await serverIs("offline")), 10_000);
  await sleep(7000);
  assert.equal(presences().length, 1); console.log("PASS presence tidak diulang");

  let c = await tab("/chat/c");
  await until("tab dibuka lagi -> idle", () => serverIs("idle"));
  await c.goto("https://claude.ai/settings");
  await until("pindah ke halaman tidak eligible -> presence", () => presences().length === 2, 10_000);
  await c.goto("https://claude.ai/chat/c");
  await until("kembali eligible -> idle", () => serverIs("idle"));

  await popup.close();
  await killWorker();
  await c.close();
  await until("worker mati: event tab membangunkan, presence terkirim", () => presences().length === 3, 15_000);
  c = await tab("/chat/d");
  await until("heartbeat lagi", () => serverIs("idle"));
  await sleep(1000);
  await killWorker();
  const n = beats().length;
  // Tanpa popup dan tanpa event tab: hanya alarm yang bisa membangunkan.
  await until("worker mati tanpa event: alarm memulihkan heartbeat", () => beats().length > n, 75_000);

  await openPopup();
  await backend.revoke();
  await until("revoke di server -> credential dihapus, minta pair ulang",
    async () => !(await state()).paired && (await state()).notice === "revoked");
  await until("popup menampilkan form pairing dan pemberitahuan",
    async () => (await popup.isVisible("#code")) && (await popup.isVisible("#notice")), 5000);
  const m = calls.length; await sleep(18_000);
  assert.equal(calls.length, m); console.log("PASS setelah dicabut: tidak ada request");

  await pairViaPopup(await backend.newCode());
  await until("pair ulang -> idle", () => serverIs("idle"));
  await popup.click("#revoke"); await popup.click("#revoke");
  await until("cabut dari popup -> server offline, lokal bersih",
    async () => !(await state()).paired && (await serverIs("offline")) && calls.some((x) => x.path === "revoke-device" && x.status === 200));

  for (const x of calls) {
    const allowed = { "pair-device": "code", heartbeat: "detected_at,device_id,status",
      presence: "detected_at,device_id,event", "revoke-device": "device_id" }[x.path];
    assert.equal(Object.keys(x.body).sort().join(), allowed, x.path);
  }
  assert.ok(!JSON.stringify(calls).includes("RAHASIA")); console.log("PASS payload hanya field kontrak, tanpa isi halaman");
} finally { await ctx.close(); server.close(); await backend.close?.(); }
