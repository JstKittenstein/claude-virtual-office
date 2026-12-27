"use strict";
(() => {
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
  var OFFLINE_TIMEOUT_MS = 6e4;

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

  // src/api.ts
  async function post(apiBase, path, body, token, fetcher) {
    try {
      const res = await fetcher(`${apiBase}/functions/v1/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...token ? { Authorization: `Bearer ${token}` } : {} },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(1e4),
        redirect: "error"
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success === true) return { kind: "ok", data };
      const error = typeof data?.error === "string" ? data.error : `HTTP_${res.status}`;
      if (res.status === 401 && error === "UNAUTHORIZED" || res.status === 403 && error === "DEVICE_REVOKED")
        return { kind: "revoked", error };
      if (res.status === 400) return { kind: "rejected", error };
      return { kind: "retry", error, retryAfterMs: (Number(res.headers.get("Retry-After")) || 0) * 1e3 };
    } catch {
      return { kind: "retry", error: "NETWORK", retryAfterMs: 0 };
    }
  }

  // src/heartbeat.ts
  var initialLink = () => ({
    lastAttemptAt: 0,
    lastSuccessAt: null,
    lastSentStatus: null,
    nextAllowedAt: 0,
    intervalMs: HEARTBEAT_INTERVAL_MS,
    failures: 0,
    connection: "waiting",
    error: null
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
    if (link.connection === "revoked" || link.connection === "rejected" || now < link.nextAllowedAt) return false;
    if (link.connection === "retrying") return true;
    return status !== link.lastSentStatus || now - link.lastAttemptAt >= link.intervalMs;
  }
  function failedLink(link, res, now) {
    const base = { ...link, lastAttemptAt: now, error: res.error };
    if (res.kind !== "retry") return { ...base, connection: res.kind };
    const failures = link.failures + 1;
    const floor = res.error === "CLOCK_SKEW" ? 3e4 : res.retryAfterMs;
    return { ...base, failures, connection: "retrying", nextAllowedAt: now + Math.max(backoffMs(failures), floor) };
  }
  async function tickHeartbeat(cred, link, state, now, fetcher = fetch) {
    if (state !== "working" && state !== "idle") return { ...link, lastSentStatus: null };
    if (!isDue(link, state, now)) return link;
    const body = { device_id: cred.deviceId, status: state, detected_at: new Date(now).toISOString() };
    const res = await post(cred.apiBase, "heartbeat", body, cred.deviceToken, fetcher);
    if (res.kind !== "ok") return failedLink(link, res, now);
    return {
      ...link,
      lastAttemptAt: now,
      lastSuccessAt: now,
      lastSentStatus: state,
      failures: 0,
      nextAllowedAt: 0,
      intervalMs: clamp(Number(res.data.next_heartbeat_ms)),
      connection: "ok",
      error: null
    };
  }

  // src/monitor.ts
  var NO_TAB_GRACE_MS = 2e3;
  var CODE_RE = /^[A-HJ-NP-Z2-9]{8}$/;
  var TOKEN_RE = /^[\x21-\x7e]+$/;
  var initialState = () => ({
    stab: { current: "no_tab", idleStreak: 0 },
    tabCount: 0,
    link: initialLink(),
    online: false,
    lastReportAt: 0,
    noTabSince: null
  });
  function createMonitor(deps) {
    const { local, session, observeTabs: observeTabs2 } = deps;
    const fetcher = deps.fetcher ?? ((input, init) => fetch(input, init));
    const now = deps.now ?? Date.now;
    let chain = Promise.resolve();
    const lock = (fn) => {
      const run = chain.then(fn);
      chain = run.catch(() => {
      });
      return run;
    };
    const read = async (area2, key) => (await area2.get(key))[key];
    const getCred = () => read(local, "credential");
    const getState = async () => await read(session, "state") ?? initialState();
    const setState = (state) => session.set({ state });
    async function status() {
      const [cred, device, notice, state] = await Promise.all(
        [getCred(), read(local, "device"), read(local, "notice"), getState()]
      );
      return {
        paired: Boolean(cred),
        deviceId: cred?.deviceId ?? null,
        apiBase: cred?.apiBase ?? null,
        device: cred ? device ?? null : null,
        notice: notice ?? null,
        state: state.stab.current,
        tabCount: state.tabCount,
        link: state.link
      };
    }
    const changed = async () => deps.onChange?.(await status());
    async function forget(notice) {
      await local.remove("credential");
      await local.remove("device");
      if (notice) await local.set({ notice });
      else await local.remove("notice");
      await setState(initialState());
    }
    async function store(cred, device) {
      await forget(null);
      await local.set({ credential: cred, ...device ? { device } : {} });
    }
    async function step() {
      const tabs = await observeTabs2();
      const state = await getState();
      state.tabCount = tabs.length;
      state.stab = stabilize(state.stab, aggregate(tabs));
      const cred = await getCred();
      if (!cred) return setState(state);
      const at = now();
      const current = state.stab.current;
      if (current === "no_tab") {
        state.noTabSince ??= at;
        state.link.lastSentStatus = null;
        if (state.online && at - state.lastReportAt >= OFFLINE_TIMEOUT_MS) state.online = false;
        if (state.online && at - state.noTabSince >= NO_TAB_GRACE_MS && at >= state.link.nextAllowedAt && state.link.connection !== "rejected") {
          const body = {
            device_id: cred.deviceId,
            event: "no_eligible_tab",
            detected_at: new Date(at).toISOString()
          };
          const res = await post(cred.apiBase, "presence", body, cred.deviceToken, fetcher);
          if (res.kind === "ok") {
            state.online = false;
            state.link = { ...state.link, connection: "ok", failures: 0, nextAllowedAt: 0, error: null, lastSuccessAt: at };
          } else state.link = failedLink(state.link, res, at);
        }
      } else {
        state.noTabSince = null;
        if ((current === "working" || current === "idle") && isDue(state.link, current, at)) {
          state.online = true;
          state.lastReportAt = at;
          await setState(state);
        }
        state.link = await tickHeartbeat(cred, state.link, current, at, fetcher);
      }
      if (state.link.connection === "revoked") return forget("revoked");
      await setState(state);
    }
    let queued = null;
    const tick2 = () => queued ??= lock(async () => {
      queued = null;
      await step();
      await changed();
    });
    let pairing = false;
    async function pair(input) {
      const apiBase = parseApiBase(input.apiBase);
      const code = input.code.replace(/[\s-]/g, "").toUpperCase();
      if (!apiBase) return { ok: false, error: "BAD_URL" };
      if (!CODE_RE.test(code)) return { ok: false, error: "BAD_CODE_FORMAT" };
      if (pairing) return { ok: false, error: "IN_PROGRESS" };
      pairing = true;
      try {
        if (await getCred()) return { ok: false, error: "ALREADY_PAIRED" };
        const deviceName = input.deviceName.trim().slice(0, 80) || null;
        const body = { code, ...deviceName ? { device_name: deviceName } : {} };
        const res = await post(apiBase, "pair-device", body, null, fetcher);
        if (res.kind !== "ok") return { ok: false, error: res.error };
        const { device_id, device_token, employee } = res.data;
        if (typeof device_id !== "string" || !TOKEN_RE.test(String(device_token ?? "")) || typeof employee?.name !== "string")
          return { ok: false, error: "BAD_RESPONSE" };
        await lock(async () => {
          await store({ apiBase, deviceId: device_id, deviceToken: device_token }, {
            employee: { id: employee.id, name: employee.name, desk_number: employee.desk_number },
            deviceName,
            pairedAt: new Date(now()).toISOString()
          });
          await changed();
        });
        void tick2();
        return { ok: true };
      } finally {
        pairing = false;
      }
    }
    async function saveCredential(input) {
      const apiBase = parseApiBase(input.apiBase);
      const deviceId = input.deviceId.trim(), deviceToken = input.deviceToken.trim();
      if (!apiBase || !deviceId || !TOKEN_RE.test(deviceToken)) return { ok: false, error: "BAD_INPUT" };
      await lock(async () => {
        await store({ apiBase, deviceId, deviceToken }, null);
        await changed();
      });
      void tick2();
      return { ok: true };
    }
    const disconnectLocal = () => lock(async () => {
      await forget(null);
      await changed();
      return { ok: true };
    });
    const revoke = () => lock(async () => {
      const cred = await getCred();
      if (!cred) return { ok: false, error: "NOT_PAIRED" };
      const body = { device_id: cred.deviceId };
      const res = await post(cred.apiBase, "revoke-device", body, cred.deviceToken, fetcher);
      if (res.kind !== "ok" && res.kind !== "revoked") return { ok: false, error: res.error };
      await forget(null);
      await changed();
      return { ok: true };
    });
    return { tick: tick2, status, pair, saveCredential, disconnectLocal, revoke };
  }

  // src/background.ts
  var PROBE_MS = 3e3;
  var PROBE_TIMEOUT_MS = 2e3;
  var CLAUDE = "https://claude.ai/*";
  var ready = chrome.storage.local.setAccessLevel?.({ accessLevel: "TRUSTED_CONTEXTS" }) ?? Promise.resolve();
  var area = (a) => ({
    get: async (k) => {
      await ready;
      return a.get(k);
    },
    set: async (v) => {
      await ready;
      await a.set(v);
    },
    remove: async (k) => {
      await ready;
      await a.remove(k);
    }
  });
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
  async function observeTabs() {
    const tabs = await chrome.tabs.query({ url: CLAUDE });
    const candidates = tabs.filter((t) => t.id !== void 0 && !t.discarded && isEligibleUrl(t.url));
    const results = await Promise.all(candidates.map((t) => probeTab(t.id)));
    return results.filter((r) => r.eligible).map((r) => r.state);
  }
  async function updateBadge(s) {
    const [text, color] = !s.paired ? [s.notice === "revoked" ? "!" : "", "#b91c1c"] : s.link.connection === "rejected" ? ["!", "#b91c1c"] : s.link.connection === "retrying" ? ["\u2026", "#b45309"] : s.state === "working" ? ["W", "#15803d"] : s.state === "idle" ? ["I", "#1d4ed8"] : s.state === "unknown" ? ["?", "#b45309"] : ["\u2013", "#666666"];
    await chrome.action.setBadgeText({ text });
    await chrome.action.setBadgeBackgroundColor({ color });
  }
  var monitor = createMonitor({
    local: area(chrome.storage.local),
    session: area(chrome.storage.session),
    observeTabs,
    onChange: updateBadge
  });
  var tick = () => void monitor.tick().catch((e) => console.warn("tick", e?.message));
  var tabGone = () => {
    tick();
    setTimeout(tick, NO_TAB_GRACE_MS + 100);
  };
  setInterval(tick, PROBE_MS);
  void chrome.alarms.get("revive").then(async (a) => {
    if (!a) await chrome.alarms.create("revive", { periodInMinutes: 0.5 });
  });
  chrome.alarms.onAlarm.addListener(tick);
  chrome.tabs.onRemoved.addListener(tabGone);
  chrome.tabs.onReplaced.addListener(tabGone);
  chrome.tabs.onUpdated.addListener((_id, info) => {
    if (info.url || info.discarded) tabGone();
    else if (info.status === "complete") tick();
  });
  chrome.runtime.onStartup.addListener(tick);
  chrome.runtime.onInstalled.addListener(async () => {
    for (const tab of await chrome.tabs.query({ url: CLAUDE })) {
      if (tab.id !== void 0) await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] }).catch(() => {
      });
    }
    tick();
  });
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (sender.id !== chrome.runtime.id || !sender.url?.startsWith(chrome.runtime.getURL(""))) return false;
    const str = (k) => String(msg?.[k] ?? "");
    const run = msg?.type === "status" ? monitor.status() : msg?.type === "pair" ? monitor.pair({ apiBase: str("apiBase"), code: str("code"), deviceName: str("deviceName") }) : msg?.type === "saveCredential" ? monitor.saveCredential({ apiBase: str("apiBase"), deviceId: str("deviceId"), deviceToken: str("deviceToken") }) : msg?.type === "revoke" ? monitor.revoke() : msg?.type === "disconnect" ? monitor.disconnectLocal() : null;
    if (!run) return false;
    void run.then(reply, () => reply({ ok: false, error: "EXTENSION_ERROR" }));
    return true;
  });
  tick();
})();
