import { aggregate, stabilize, type Stabilizer } from "./aggregate.ts";
import type { TabState } from "./detect.ts";
import { isEligibleUrl } from "./detect.ts";
import { initialLink, parseApiBase, tickHeartbeat, type Credential, type Link } from "./heartbeat.ts";

const PROBE_MS = 3_000;
const PROBE_TIMEOUT_MS = 2_000;

let stab: Stabilizer = { current: "no_tab", idleStreak: 0 };
let tabCount = 0;
let running = false;
let generation = 0; // naik saat credential berubah, supaya hasil request lama dibuang

const ready = (async () => {
  // Content script tidak boleh membaca credential.
  await chrome.storage.local.setAccessLevel?.({ accessLevel: "TRUSTED_CONTEXTS" });
})();

const getCred = async () => (await chrome.storage.local.get("credential")).credential as Credential | undefined;
const getLink = async () => ((await chrome.storage.session.get("link")).link as Link | undefined) ?? initialLink();

async function probeTab(tabId: number): Promise<{ eligible: boolean; state: TabState }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const res = await Promise.race([
      chrome.tabs.sendMessage(tabId, { type: "probe" }),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("timeout")), PROBE_TIMEOUT_MS); }),
    ]);
    return res ?? { eligible: true, state: "unknown" };
  } catch { return { eligible: true, state: "unknown" }; }
  finally { clearTimeout(timer); }
}

async function tick(): Promise<void> {
  if (running) return;
  running = true;
  try {
    await ready;
    const tabs = await chrome.tabs.query({ url: "https://claude.ai/*" });
    // Tab discarded tidak punya halaman hidup, jadi tidak bisa sedang generating.
    const candidates = tabs.filter((t) => t.id !== undefined && !t.discarded && isEligibleUrl(t.url));
    const results = (await Promise.all(candidates.map((t) => probeTab(t.id!)))).filter((r) => r.eligible);
    tabCount = results.length;
    stab = stabilize(stab, aggregate(results.map((r) => r.state)));

    const cred = await getCred();
    if (cred) {
      const startedAt = generation;
      const link = await tickHeartbeat(cred, await getLink(), stab.current, Date.now());
      if (startedAt === generation) await chrome.storage.session.set({ link });
    }
    await updateBadge(Boolean(cred));
  } finally { running = false; }
}

async function updateBadge(paired: boolean): Promise<void> {
  const link = await getLink();
  const [text, color] = !paired ? ["", "#666666"]
    : link.connection === "unauthorized" ? ["!", "#b91c1c"]
    : link.connection === "retrying" ? ["…", "#b45309"]
    : stab.current === "working" ? ["W", "#15803d"]
    : stab.current === "idle" ? ["I", "#1d4ed8"]
    : stab.current === "unknown" ? ["?", "#b45309"] : ["–", "#666666"];
  await chrome.action.setBadgeText({ text });
  await chrome.action.setBadgeBackgroundColor({ color });
}

// Panggilan chrome.* di dalam tick menjaga service worker tetap hidup; alarm membangunkannya kalau mati.
setInterval(() => void tick(), PROBE_MS);
chrome.alarms.create("revive", { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener(() => void tick());
chrome.tabs.onRemoved.addListener(() => void tick());
chrome.tabs.onUpdated.addListener((_id, info) => { if (info.url || info.status === "complete") void tick(); });
chrome.runtime.onStartup.addListener(() => void tick());

// Tab Claude yang sudah terbuka saat install/update belum punya content script.
chrome.runtime.onInstalled.addListener(async () => {
  for (const tab of await chrome.tabs.query({ url: "https://claude.ai/*" })) {
    if (tab.id !== undefined) await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] }).catch(() => {});
  }
  void tick();
});

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  // Hanya halaman extension sendiri (popup), bukan content script.
  if (sender.id !== chrome.runtime.id || !sender.url?.startsWith(chrome.runtime.getURL(""))) return false;
  void (async () => {
    await ready;
    if (msg?.type === "status") {
      const cred = await getCred();
      reply({ paired: Boolean(cred), deviceId: cred?.deviceId ?? null, apiBase: cred?.apiBase ?? null,
        state: stab.current, tabCount, link: await getLink() });
    } else if (msg?.type === "saveCredential") {
      const apiBase = parseApiBase(String(msg.apiBase ?? ""));
      const deviceId = String(msg.deviceId ?? "").trim();
      const deviceToken = String(msg.deviceToken ?? "").trim();
      if (!apiBase || !deviceId || !/^[\x21-\x7e]+$/.test(deviceToken)) return reply({ ok: false });
      generation++;
      await chrome.storage.local.set({ credential: { apiBase, deviceId, deviceToken } satisfies Credential });
      await chrome.storage.session.remove("link");
      reply({ ok: true });
      void tick();
    } else if (msg?.type === "disconnect") {
      generation++;
      await chrome.storage.local.remove("credential");
      await chrome.storage.session.remove("link");
      await updateBadge(false);
      reply({ ok: true });
    }
  })();
  return true;
});

void tick();
