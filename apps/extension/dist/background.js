"use strict";
(() => {
  // src/aggregate.ts
  function aggregate(states) {
    if (states.includes("working")) return "working";
    if (states.includes("unknown")) return "unknown";
    return states.length ? "idle" : "no_tab";
  }
  function stabilize(prev, next) {
    if (prev.current === "working" && next === "idle" && prev.idleStreak < 1)
      return { current: "working", idleStreak: prev.idleStreak + 1 };
    return { current: next, idleStreak: 0 };
  }

  // src/detect.ts
  function isEligibleUrl(raw) {
    if (!raw) return false;
    try {
      const u = new URL(raw);
      if (u.protocol !== "https:" || u.hostname !== "claude.ai") return false;
      return u.pathname === "/" || /^\/(new|chat|project)(\/|$)/.test(u.pathname);
    } catch {
      return false;
    }
  }

  // ../../packages/contracts/src/index.ts
  var HEARTBEAT_INTERVAL_MS = 15e3;

  // src/heartbeat.ts
  var initialLink = () => ({
    lastAttemptAt: 0,
    lastSuccessAt: null,
    lastSentStatus: null,
    nextAllowedAt: 0,
    intervalMs: HEARTBEAT_INTERVAL_MS,
    failures: 0,
    connection: "waiting"
  });
  var backoffMs = (failures) => Math.min(3e4, 2e3 * 2 ** (failures - 1));
  var clamp = (n) => Number.isFinite(n) ? Math.min(3e4, Math.max(5e3, n)) : HEARTBEAT_INTERVAL_MS;
  function parseApiBase(raw) {
    try {
      const u = new URL(raw.trim());
      const ok = u.protocol === "https:" && u.hostname.endsWith(".supabase.co") || u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1");
      return ok && !u.username && !u.password ? u.origin : null;
    } catch {
      return null;
    }
  }
  function isDue(link, status, now) {
    if (link.connection === "unauthorized" || now < link.nextAllowedAt) return false;
    if (link.connection === "retrying") return true;
    return status !== link.lastSentStatus || now - link.lastAttemptAt >= link.intervalMs;
  }
  async function tickHeartbeat(cred, link, state, now, fetcher = fetch) {
    if (state !== "working" && state !== "idle") return { ...link, lastSentStatus: null };
    if (!isDue(link, state, now)) return link;
    const body = { device_id: cred.deviceId, status: state, detected_at: new Date(now).toISOString() };
    const base = { ...link, lastAttemptAt: now };
    const fail = (retryAfterMs = 0) => {
      const failures = link.failures + 1;
      return { ...base, failures, connection: "retrying", nextAllowedAt: now + Math.max(backoffMs(failures), retryAfterMs) };
    };
    try {
      const res = await fetcher(`${cred.apiBase}/functions/v1/heartbeat`, {
        method: "POST",
        headers: { Authorization: `Bearer ${cred.deviceToken}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(1e4),
        redirect: "error"
      });
      if (res.status === 401 || res.status === 403) return { ...base, connection: "unauthorized" };
      if (!res.ok) return fail((Number(res.headers.get("Retry-After")) || 0) * 1e3);
      const data = await res.json();
      if (data?.success !== true) return fail();
      return {
        ...base,
        lastSuccessAt: now,
        lastSentStatus: state,
        failures: 0,
        nextAllowedAt: 0,
        intervalMs: clamp(data.next_heartbeat_ms),
        connection: "ok"
      };
    } catch {
      return fail();
    }
  }

  // src/background.ts
  var PROBE_MS = 3e3;
  var PROBE_TIMEOUT_MS = 2e3;
  var stab = { current: "no_tab", idleStreak: 0 };
  var tabCount = 0;
  var running = false;
  var generation = 0;
  var ready = (async () => {
    await chrome.storage.local.setAccessLevel?.({ accessLevel: "TRUSTED_CONTEXTS" });
  })();
  var getCred = async () => (await chrome.storage.local.get("credential")).credential;
  var getLink = async () => (await chrome.storage.session.get("link")).link ?? initialLink();
  async function probeTab(tabId) {
    let timer;
    try {
      const res = await Promise.race([
        chrome.tabs.sendMessage(tabId, { type: "probe" }),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error("timeout")), PROBE_TIMEOUT_MS);
        })
      ]);
      return res ?? { eligible: true, state: "unknown" };
    } catch {
      return { eligible: true, state: "unknown" };
    } finally {
      clearTimeout(timer);
    }
  }
  async function tick() {
    if (running) return;
    running = true;
    try {
      await ready;
      const tabs = await chrome.tabs.query({ url: "https://claude.ai/*" });
      const candidates = tabs.filter((t) => t.id !== void 0 && !t.discarded && isEligibleUrl(t.url));
      const results = (await Promise.all(candidates.map((t) => probeTab(t.id)))).filter((r) => r.eligible);
      tabCount = results.length;
      stab = stabilize(stab, aggregate(results.map((r) => r.state)));
      const cred = await getCred();
      if (cred) {
        const startedAt = generation;
        const link = await tickHeartbeat(cred, await getLink(), stab.current, Date.now());
        if (startedAt === generation) await chrome.storage.session.set({ link });
      }
      await updateBadge(Boolean(cred));
    } finally {
      running = false;
    }
  }
  async function updateBadge(paired) {
    const link = await getLink();
    const [text, color] = !paired ? ["", "#666666"] : link.connection === "unauthorized" ? ["!", "#b91c1c"] : link.connection === "retrying" ? ["\u2026", "#b45309"] : stab.current === "working" ? ["W", "#15803d"] : stab.current === "idle" ? ["I", "#1d4ed8"] : stab.current === "unknown" ? ["?", "#b45309"] : ["\u2013", "#666666"];
    await chrome.action.setBadgeText({ text });
    await chrome.action.setBadgeBackgroundColor({ color });
  }
  setInterval(() => void tick(), PROBE_MS);
  chrome.alarms.create("revive", { periodInMinutes: 0.5 });
  chrome.alarms.onAlarm.addListener(() => void tick());
  chrome.tabs.onRemoved.addListener(() => void tick());
  chrome.tabs.onUpdated.addListener((_id, info) => {
    if (info.url || info.status === "complete") void tick();
  });
  chrome.runtime.onStartup.addListener(() => void tick());
  chrome.runtime.onInstalled.addListener(async () => {
    for (const tab of await chrome.tabs.query({ url: "https://claude.ai/*" })) {
      if (tab.id !== void 0) await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] }).catch(() => {
      });
    }
    void tick();
  });
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (sender.id !== chrome.runtime.id || !sender.url?.startsWith(chrome.runtime.getURL(""))) return false;
    void (async () => {
      await ready;
      if (msg?.type === "status") {
        const cred = await getCred();
        reply({
          paired: Boolean(cred),
          deviceId: cred?.deviceId ?? null,
          apiBase: cred?.apiBase ?? null,
          state: stab.current,
          tabCount,
          link: await getLink()
        });
      } else if (msg?.type === "saveCredential") {
        const apiBase = parseApiBase(String(msg.apiBase ?? ""));
        const deviceId = String(msg.deviceId ?? "").trim();
        const deviceToken = String(msg.deviceToken ?? "").trim();
        if (!apiBase || !deviceId || !/^[\x21-\x7e]+$/.test(deviceToken)) return reply({ ok: false });
        generation++;
        await chrome.storage.local.set({ credential: { apiBase, deviceId, deviceToken } });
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
})();
