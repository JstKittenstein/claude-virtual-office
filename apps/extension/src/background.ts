/** Hanya penghubung chrome.* ke monitor.ts. Semua listener didaftarkan sinkron di top level. */
import type { TabState } from "./detect.ts";
import { isEligibleUrl } from "./detect.ts";
import { createMonitor, NO_TAB_GRACE_MS, type Area, type Status } from "./monitor.ts";

const PROBE_MS = 3_000;
const PROBE_TIMEOUT_MS = 2_000;
const CLAUDE = "https://claude.ai/*";

// Content script tidak boleh membaca credential. Storage baru dipakai setelah ini selesai.
const ready: Promise<void> = chrome.storage.local.setAccessLevel?.({ accessLevel: "TRUSTED_CONTEXTS" })
  ?? Promise.resolve();
const area = (a: chrome.storage.StorageArea): Area => ({
  get: async (k) => { await ready; return a.get(k); },
  set: async (v) => { await ready; await a.set(v); },
  remove: async (k) => { await ready; await a.remove(k); },
});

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

async function observeTabs(): Promise<TabState[]> {
  const tabs = await chrome.tabs.query({ url: CLAUDE });
  // Tab discarded tidak punya halaman hidup, jadi tidak bisa sedang generating.
  const candidates = tabs.filter((t) => t.id !== undefined && !t.discarded && isEligibleUrl(t.url));
  const results = await Promise.all(candidates.map((t) => probeTab(t.id!)));
  return results.filter((r) => r.eligible).map((r) => r.state);
}

async function updateBadge(s: Status): Promise<void> {
  const [text, color] = !s.paired ? [s.notice === "revoked" ? "!" : "", "#b91c1c"]
    : s.link.connection === "rejected" ? ["!", "#b91c1c"]
    : s.link.connection === "retrying" ? ["…", "#b45309"]
    : s.state === "working" ? ["W", "#15803d"]
    : s.state === "idle" ? ["I", "#1d4ed8"]
    : s.state === "unknown" ? ["?", "#b45309"] : ["–", "#666666"];
  await chrome.action.setBadgeText({ text: text! });
  await chrome.action.setBadgeBackgroundColor({ color: color! });
}

const monitor = createMonitor({ local: area(chrome.storage.local), session: area(chrome.storage.session),
  observeTabs, onChange: updateBadge });
const tick = () => void monitor.tick().catch((e) => console.warn("tick", e?.message));
/** Tick kedua setelah masa tenggang, supaya event no-tab tidak menunggu probe berikutnya. */
const tabGone = () => { tick(); setTimeout(tick, NO_TAB_GRACE_MS + 100); };

// Panggilan chrome.* di dalam tick menjaga service worker tetap hidup; alarm membangunkannya kalau mati.
setInterval(tick, PROBE_MS);
// create() pada nama yang sama me-reset jadwal, jadi buat hanya kalau belum ada.
void chrome.alarms.get("revive").then(async (a) => { if (!a) await chrome.alarms.create("revive", { periodInMinutes: 0.5 }); });
chrome.alarms.onAlarm.addListener(tick);
chrome.tabs.onRemoved.addListener(tabGone);
chrome.tabs.onReplaced.addListener(tabGone);
chrome.tabs.onUpdated.addListener((_id, info) => {
  if (info.url || info.discarded) tabGone();
  else if (info.status === "complete") tick();
});
chrome.runtime.onStartup.addListener(tick);

// Tab Claude yang sudah terbuka saat install/update belum punya content script.
chrome.runtime.onInstalled.addListener(async () => {
  for (const tab of await chrome.tabs.query({ url: CLAUDE })) {
    if (tab.id !== undefined) await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] }).catch(() => {});
  }
  tick();
});

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  // Hanya halaman extension sendiri (popup), bukan content script.
  if (sender.id !== chrome.runtime.id || !sender.url?.startsWith(chrome.runtime.getURL(""))) return false;
  const str = (k: string) => String(msg?.[k] ?? "");
  const run =
    msg?.type === "status" ? monitor.status()
    : msg?.type === "pair" ? monitor.pair({ apiBase: str("apiBase"), code: str("code"), deviceName: str("deviceName") })
    : msg?.type === "saveCredential"
      ? monitor.saveCredential({ apiBase: str("apiBase"), deviceId: str("deviceId"), deviceToken: str("deviceToken") })
    : msg?.type === "revoke" ? monitor.revoke()
    : msg?.type === "disconnect" ? monitor.disconnectLocal()
    : null;
  if (!run) return false;
  void run.then(reply, () => reply({ ok: false, error: "EXTENSION_ERROR" }));
  return true;
});

tick();
