import { SELECTORS } from "./selectors.ts";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const LABEL: Record<string, string> = { working: "Working", idle: "Idle", unknown: "Tidak diketahui (tidak dikirim)",
  no_tab: "Tidak ada tab Claude", waiting: "Menunggu", ok: "Terhubung", retrying: "Mencoba lagi…",
  rejected: "Ditolak server, pengiriman berhenti" };
const ERROR: Record<string, string> = {
  INVALID_OR_EXPIRED_CODE: "Kode salah, kedaluwarsa, atau sudah dipakai. Minta kode baru ke admin.",
  BAD_CODE_FORMAT: "Format kode salah: 8 karakter (tanpa I, O, 0, 1).",
  BAD_URL: "URL Supabase tidak valid.", BAD_INPUT: "URL atau credential tidak valid.",
  NETWORK: "Server tidak terjangkau. Kalau kode ternyata sudah terpakai, minta kode baru.",
  INTERNAL_ERROR: "Server error. Coba lagi.", IN_PROGRESS: "Pairing sedang berjalan.",
  ALREADY_PAIRED: "Sudah terhubung.", CLOCK_SKEW: "Jam PC beda lebih dari 5 menit dari server.",
};
const explain = (code: string) => ERROR[code] ?? `Gagal (${code}).`;
const value = (id: string) => $<HTMLInputElement>(id).value;
const send = (message: object) => chrome.runtime.sendMessage(message);

if (!SELECTORS.validatedOn) {
  $("warn").textContent = "Selector deteksi belum divalidasi di Claude Web. Status bisa salah.";
  $("warn").hidden = false;
}

async function refresh(): Promise<void> {
  const s = await send({ type: "status" });
  if (!s) return;
  $("state").textContent = LABEL[s.state] ?? s.state;
  $("tabs").textContent = String(s.tabCount);
  $("conn").textContent = !s.paired ? "Belum terhubung"
    : s.link.error === "CLOCK_SKEW" ? explain("CLOCK_SKEW") : LABEL[s.link.connection] ?? "";
  $("last").textContent = s.link.lastSuccessAt ? new Date(s.link.lastSuccessAt).toLocaleTimeString("id-ID") : "Belum pernah";
  $("device").textContent = s.paired ? s.device?.deviceName ?? s.deviceId : "-";
  $("device").title = s.deviceId ?? "";
  $("employee").textContent = s.device?.employee.name ?? (s.paired ? "Tidak diketahui (credential manual)" : "-");
  $("desk").textContent = s.device ? String(s.device.employee.desk_number) : "-";
  $("notice").hidden = s.notice !== "revoked";
  $("notice").textContent = "Device dicabut atau credential ditolak server. Minta kode baru lalu pair ulang.";
  $("pair").hidden = s.paired;
  $("paired").hidden = !s.paired;
}

/** Cegah klik ganda selama request berjalan. */
async function action(button: HTMLButtonElement, message: object, done: string): Promise<boolean> {
  button.disabled = true;
  $("pairMsg").textContent = "Memproses…";
  try {
    const res = await send(message);
    $("pairMsg").textContent = res?.ok ? done : explain(res?.error ?? "EXTENSION_ERROR");
    return Boolean(res?.ok);
  } finally {
    button.disabled = false;
    await refresh();
  }
}

$("pair").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (await action($("pairBtn"), { type: "pair", apiBase: value("server"), code: value("code"),
    deviceName: value("deviceName") }, "Terhubung.")) $<HTMLInputElement>("code").value = "";
});
$("dev").addEventListener("submit", async (e) => {
  e.preventDefault();
  const res = await send({ type: "saveCredential",
    apiBase: value("apiBase"), deviceId: value("deviceId"), deviceToken: value("deviceToken") });
  $("msg").textContent = res?.ok ? "Tersimpan" : explain(res?.error ?? "EXTENSION_ERROR");
  if (res?.ok) $<HTMLInputElement>("deviceToken").value = "";
  await refresh();
});
// Dua klik untuk mencabut: confirm() di popup extension tidak andal.
let armed = false;
$("revoke").addEventListener("click", async () => {
  const button = $<HTMLButtonElement>("revoke");
  if (!armed) { armed = true; button.textContent = "Klik lagi untuk mencabut"; return; }
  armed = false;
  button.textContent = "Cabut device di server";
  await action(button, { type: "revoke" }, "Device dicabut di server.");
});
$("disconnect").addEventListener("click", () =>
  action($("disconnect"), { type: "disconnect" }, "Dihapus dari browser ini. Token masih aktif di server."));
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
