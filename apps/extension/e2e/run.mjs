// E2E di Chromium asli dengan halaman claude.ai TIRUAN dan server heartbeat TIRUAN.
// Membuktikan alur extension, BUKAN kecocokan selector dengan Claude Web asli.
import { chromium } from "playwright";
import { createServer } from "node:http";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const dist = fileURLToPath(new URL("../dist", import.meta.url));
const beats = []; let mode = 200;
const server = createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "authorization,content-type");
  if (req.method === "OPTIONS") return res.writeHead(204).end();
  let body = ""; req.on("data", (c) => (body += c)); req.on("end", () => {
    beats.push({ at: Date.now(), auth: req.headers.authorization, mode, ...JSON.parse(body) });
    res.writeHead(mode, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ success: mode === 200, server_time: new Date().toISOString(), next_heartbeat_ms: 15000 }));
  });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));

const ctx = await chromium.launchPersistentContext(await mkdtemp(join(tmpdir(), "cvo-")), {
  channel: "chromium", args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
});
await ctx.route("https://claude.ai/**", (r) => r.fulfill({ contentType: "text/html",
  body: '<fieldset><div data-testid="chat-input" contenteditable="true">RAHASIA-PROMPT</div><div id="slot"></div></fieldset>' }));
const sw = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent("serviceworker"));
const id = sw.url().split("/")[2];
const popup = await ctx.newPage();
await popup.goto(`chrome-extension://${id}/popup.html`);
const state = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: "status" }));

async function until(label, fn, ms = 25000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn()) return console.log("PASS", label); await new Promise((r) => setTimeout(r, 250)); }
  throw new Error("FAIL " + label);
}
const gen = (page, on) => page.evaluate((on) => { document.querySelector("#slot").innerHTML = on ? '<button aria-label="Stop response">x</button>' : ""; }, on);
const last = () => beats.at(-1)?.status;

try {
  await popup.evaluate((apiBase) => chrome.runtime.sendMessage({ type: "saveCredential", apiBase, deviceId: "dev-e2e", deviceToken: "tok-e2e" }),
    `http://127.0.0.1:${server.address().port}`);
  const a = await ctx.newPage(); await a.goto("https://claude.ai/chat/a");
  await until("tab chat tersedia -> heartbeat idle", () => last() === "idle");
  const b = await ctx.newPage(); await b.goto("https://claude.ai/new");
  await gen(b, true);
  await until("satu dari dua tab generating -> working", () => last() === "working");
  await a.bringToFront();
  const n = beats.length;
  await until("tab background: heartbeat berkala berikutnya tetap working", () => beats.length > n && last() === "working");
  await gen(b, false);
  await until("generation selesai -> idle", () => last() === "idle");
  mode = 500;
  await gen(a, true);
  await until("server 500 -> retrying", async () => (await state()).link.connection === "retrying");
  mode = 200;
  await until("server pulih -> ok, status terkini terkirim", async () => (await state()).link.connection === "ok" && last() === "working");
  await a.evaluate(() => (document.body.innerHTML = "<p>UI berubah</p>")); await b.close();
  await until("selector hilang -> unknown", async () => (await state()).state === "unknown");
  let m = beats.length; await new Promise((r) => setTimeout(r, 18000));
  assert.equal(beats.length, m); console.log("PASS unknown: tidak ada heartbeat selama 18 dtk");
  await a.close();
  await until("semua tab ditutup -> no_tab", async () => (await state()).state === "no_tab");
  m = beats.length; await new Promise((r) => setTimeout(r, 18000));
  assert.equal(beats.length, m); console.log("PASS no_tab: tidak ada heartbeat selama 18 dtk");
  assert.ok(beats.every((x) => Object.keys(x).sort().join() === "at,auth,detected_at,device_id,mode,status"));
  assert.ok(!JSON.stringify(beats).includes("RAHASIA")); console.log("PASS payload tidak memuat isi halaman");
  const c = await ctx.newPage(); await c.goto("https://claude.ai/chat/c");
  await until("tab dibuka lagi -> reconnect idle", () => beats.length > m && last() === "idle");
  mode = 401;
  await gen(c, true);
  await until("401 -> unauthorized", async () => (await state()).link.connection === "unauthorized");
  m = beats.length; await new Promise((r) => setTimeout(r, 18000));
  assert.equal(beats.length, m); console.log("PASS unauthorized: berhenti mengirim");
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: "disconnect" }));
  assert.equal((await state()).paired, false); console.log("PASS disconnect menghapus credential");
} finally { await ctx.close(); server.close(); }
