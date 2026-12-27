import { SELECTORS } from "./selectors.ts";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const LABEL: Record<string, string> = { working: "Working", idle: "Idle", unknown: "Tidak diketahui (tidak dikirim)",
  no_tab: "Tidak ada tab Claude", waiting: "Menunggu", ok: "Terhubung", retrying: "Mencoba lagi…",
  unauthorized: "Ditolak server: device dicabut/token salah" };

if (!SELECTORS.validatedOn) {
  $("warn").textContent = "Selector deteksi belum divalidasi di Claude Web. Status bisa salah.";
  $("warn").hidden = false;
}

async function refresh(): Promise<void> {
  const s = await chrome.runtime.sendMessage({ type: "status" });
  if (!s) return;
  $("state").textContent = LABEL[s.state] ?? s.state;
  $("tabs").textContent = String(s.tabCount);
  $("conn").textContent = s.paired ? LABEL[s.link.connection] ?? "" : "Belum terhubung";
  $("last").textContent = s.link.lastSuccessAt ? new Date(s.link.lastSuccessAt).toLocaleTimeString("id-ID") : "Belum pernah";
  $("device").textContent = s.deviceId ?? "-";
}

$("dev").addEventListener("submit", async (e) => {
  e.preventDefault();
  const value = (id: string) => $<HTMLInputElement>(id).value;
  const res = await chrome.runtime.sendMessage({ type: "saveCredential",
    apiBase: value("apiBase"), deviceId: value("deviceId"), deviceToken: value("deviceToken") });
  $("msg").textContent = res?.ok ? "Tersimpan" : "URL atau credential tidak valid";
  if (res?.ok) $<HTMLInputElement>("deviceToken").value = "";
  await refresh();
});
$("disconnect").addEventListener("click", async () => {
  await chrome.runtime.sendMessage({ type: "disconnect" });
  await refresh();
});
$("diagnose").addEventListener("click", async () => {
  const out = $<HTMLTextAreaElement>("diag");
  out.hidden = false;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    out.value = JSON.stringify(await chrome.tabs.sendMessage(tab!.id!, { type: "diagnose" }), null, 2);
  } catch { out.value = "Tab aktif bukan claude.ai, atau perlu di-reload."; }
});
void refresh();
setInterval(() => void refresh(), 1000);
