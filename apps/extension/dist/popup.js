"use strict";
(() => {
  // src/selectors.ts
  var SELECTORS = {
    validatedOn: null,
    /** Bukti halaman chat siap dipakai. Tanpa ini status = unknown. */
    composer: ['[data-testid="chat-input"]', 'fieldset div.ProseMirror[contenteditable="true"]'],
    /** Bukti sedang generating. */
    generating: ['button[aria-label="Stop response"]', 'button[aria-label="Stop Response"]', '[data-is-streaming="true"]']
  };

  // src/popup.ts
  var $ = (id) => document.getElementById(id);
  var LABEL = {
    working: "Working",
    idle: "Idle",
    unknown: "Tidak diketahui (tidak dikirim)",
    no_tab: "Tidak ada tab Claude",
    waiting: "Menunggu",
    ok: "Terhubung",
    retrying: "Mencoba lagi\u2026",
    unauthorized: "Ditolak server: device dicabut/token salah"
  };
  if (!SELECTORS.validatedOn) {
    $("warn").textContent = "Selector deteksi belum divalidasi di Claude Web. Status bisa salah.";
    $("warn").hidden = false;
  }
  async function refresh() {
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
    const value = (id) => $(id).value;
    const res = await chrome.runtime.sendMessage({
      type: "saveCredential",
      apiBase: value("apiBase"),
      deviceId: value("deviceId"),
      deviceToken: value("deviceToken")
    });
    $("msg").textContent = res?.ok ? "Tersimpan" : "URL atau credential tidak valid";
    if (res?.ok) $("deviceToken").value = "";
    await refresh();
  });
  $("disconnect").addEventListener("click", async () => {
    await chrome.runtime.sendMessage({ type: "disconnect" });
    await refresh();
  });
  $("diagnose").addEventListener("click", async () => {
    const out = $("diag");
    out.hidden = false;
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      out.value = JSON.stringify(await chrome.tabs.sendMessage(tab.id, { type: "diagnose" }), null, 2);
    } catch {
      out.value = "Tab aktif bukan claude.ai, atau perlu di-reload.";
    }
  });
  void refresh();
  setInterval(() => void refresh(), 1e3);
})();
