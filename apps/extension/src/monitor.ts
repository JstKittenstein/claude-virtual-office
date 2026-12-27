/**
 * State extension: pairing, heartbeat, presence, revoke. Tanpa chrome.* supaya bisa diuji.
 * Semua perubahan state lewat satu antrean (`lock`) sehingga tidak ada request ganda atau hasil basi
 * yang menimpa state baru. State disimpan di storage.session supaya selamat saat service worker mati.
 */
import { OFFLINE_TIMEOUT_MS } from "../../../packages/contracts/src/index.ts";
import type { PairDeviceRequest, PairDeviceResponse, PresenceRequest, RevokeDeviceRequest }
  from "../../../supabase/functions/_shared/contracts.ts"; // type-only; sumber kontrak per API.md
import { aggregate, stabilize, type Stabilizer } from "./aggregate.ts";
import { post } from "./api.ts";
import type { TabState } from "./detect.ts";
import { failedLink, initialLink, isDue, parseApiBase, tickHeartbeat, type Credential, type Link }
  from "./heartbeat.ts";

/** Tab tertutup lalu langsung dibuka lagi tidak perlu membuat sesi Offline. */
export const NO_TAB_GRACE_MS = 2_000;
const CODE_RE = /^[A-HJ-NP-Z2-9]{8}$/;
const TOKEN_RE = /^[\x21-\x7e]+$/;

export interface Area {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(key: string): Promise<void>;
}
export interface Device { employee: PairDeviceResponse["employee"]; deviceName: string | null; pairedAt: string; }
interface State {
  stab: Stabilizer; tabCount: number; link: Link;
  /** Server mungkin menganggap device ini online (ada heartbeat terkirim). */
  online: boolean;
  lastReportAt: number; noTabSince: number | null;
}
const initialState = (): State => ({ stab: { current: "no_tab", idleStreak: 0 }, tabCount: 0, link: initialLink(),
  online: false, lastReportAt: 0, noTabSince: null });

export interface Deps {
  local: Area; session: Area;
  /** Satu entri per tab Claude yang eligible. */
  observeTabs(): Promise<TabState[]>;
  fetcher?: typeof fetch; now?: () => number;
  onChange?: (status: Status) => Promise<void>;
}
export type Status = Awaited<ReturnType<ReturnType<typeof createMonitor>["status"]>>;
export type Result = { ok: true } | { ok: false; error: string };

export function createMonitor(deps: Deps) {
  const { local, session, observeTabs } = deps;
  const fetcher: typeof fetch = deps.fetcher ?? ((input, init) => fetch(input, init));
  const now = deps.now ?? Date.now;

  let chain: Promise<unknown> = Promise.resolve();
  const lock = <T>(fn: () => Promise<T>): Promise<T> => {
    const run = chain.then(fn);
    chain = run.catch(() => {});
    return run;
  };

  const read = async <T>(area: Area, key: string) => (await area.get(key))[key] as T | undefined;
  const getCred = () => read<Credential>(local, "credential");
  const getState = async () => (await read<State>(session, "state")) ?? initialState();
  const setState = (state: State) => session.set({ state });

  async function status() {
    const [cred, device, notice, state] = await Promise.all(
      [getCred(), read<Device>(local, "device"), read<string>(local, "notice"), getState()]);
    // Token sengaja tidak pernah keluar dari background.
    return { paired: Boolean(cred), deviceId: cred?.deviceId ?? null, apiBase: cred?.apiBase ?? null,
      device: cred ? device ?? null : null, notice: notice ?? null,
      state: state.stab.current, tabCount: state.tabCount, link: state.link };
  }
  const changed = async () => deps.onChange?.(await status());

  async function forget(notice: string | null): Promise<void> {
    await local.remove("credential");
    await local.remove("device");
    if (notice) await local.set({ notice }); else await local.remove("notice");
    await setState(initialState());
  }

  async function store(cred: Credential, device: Device | null): Promise<void> {
    await forget(null);
    await local.set({ credential: cred, ...(device ? { device } : {}) });
  }

  async function step(): Promise<void> {
    const tabs = await observeTabs();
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
      // Sesudah timeout server, event sudah tidak berguna.
      if (state.online && at - state.lastReportAt >= OFFLINE_TIMEOUT_MS) state.online = false;
      if (state.online && at - state.noTabSince >= NO_TAB_GRACE_MS && at >= state.link.nextAllowedAt
          && state.link.connection !== "rejected") {
        const body: PresenceRequest = { device_id: cred.deviceId, event: "no_eligible_tab",
          detected_at: new Date(at).toISOString() };
        const res = await post(cred.apiBase, "presence", body, cred.deviceToken, fetcher);
        if (res.kind === "ok") {
          state.online = false;
          state.link = { ...state.link, connection: "ok", failures: 0, nextAllowedAt: 0, error: null, lastSuccessAt: at };
        } else state.link = failedLink(state.link, res, at);
      }
    } else {
      state.noTabSince = null;
      if ((current === "working" || current === "idle") && isDue(state.link, current, at)) {
        // Ditandai SEBELUM request: server bisa menerimanya walau worker mati sebelum respons tiba.
        state.online = true;
        state.lastReportAt = at;
        await setState(state);
      }
      state.link = await tickHeartbeat(cred, state.link, current, at, fetcher);
    }
    if (state.link.connection === "revoked") return forget("revoked");
    await setState(state);
  }

  /** Banyak event sekaligus (tutup window) digabung menjadi paling banyak satu tick tambahan. */
  let queued: Promise<void> | null = null;
  const tick = (): Promise<void> =>
    queued ??= lock(async () => { queued = null; await step(); await changed(); });

  let pairing = false;
  async function pair(input: { apiBase: string; code: string; deviceName: string }): Promise<Result> {
    const apiBase = parseApiBase(input.apiBase);
    const code = input.code.replace(/[\s-]/g, "").toUpperCase();
    if (!apiBase) return { ok: false, error: "BAD_URL" };
    if (!CODE_RE.test(code)) return { ok: false, error: "BAD_CODE_FORMAT" };
    if (pairing) return { ok: false, error: "IN_PROGRESS" };
    pairing = true;
    try {
      if (await getCred()) return { ok: false, error: "ALREADY_PAIRED" };
      const deviceName = input.deviceName.trim().slice(0, 80) || null;
      const body: PairDeviceRequest = { code, ...(deviceName ? { device_name: deviceName } : {}) };
      // Tidak diulang otomatis: kode sekali pakai.
      const res = await post(apiBase, "pair-device", body, null, fetcher);
      if (res.kind !== "ok") return { ok: false, error: res.error };
      const { device_id, device_token, employee } = res.data as unknown as PairDeviceResponse;
      if (typeof device_id !== "string" || !TOKEN_RE.test(String(device_token ?? "")) || typeof employee?.name !== "string")
        return { ok: false, error: "BAD_RESPONSE" };
      await lock(async () => {
        await store({ apiBase, deviceId: device_id, deviceToken: device_token }, {
          employee: { id: employee.id, name: employee.name, desk_number: employee.desk_number },
          deviceName, pairedAt: new Date(now()).toISOString() });
        await changed();
      });
      void tick();
      return { ok: true };
    } finally { pairing = false; }
  }

  /** Mode developer: credential dibuat manual di backend. */
  async function saveCredential(input: { apiBase: string; deviceId: string; deviceToken: string }): Promise<Result> {
    const apiBase = parseApiBase(input.apiBase);
    const deviceId = input.deviceId.trim(), deviceToken = input.deviceToken.trim();
    if (!apiBase || !deviceId || !TOKEN_RE.test(deviceToken)) return { ok: false, error: "BAD_INPUT" };
    await lock(async () => { await store({ apiBase, deviceId, deviceToken }, null); await changed(); });
    void tick();
    return { ok: true };
  }

  /** Hanya menghapus di browser ini. Token TETAP aktif di server. */
  const disconnectLocal = (): Promise<Result> =>
    lock(async () => { await forget(null); await changed(); return { ok: true }; });

  /** Cabut di server. Credential lokal hanya dihapus kalau server memastikan token tidak berlaku lagi. */
  const revoke = (): Promise<Result> => lock(async () => {
    const cred = await getCred();
    if (!cred) return { ok: false, error: "NOT_PAIRED" };
    const body: RevokeDeviceRequest = { device_id: cred.deviceId };
    const res = await post(cred.apiBase, "revoke-device", body, cred.deviceToken, fetcher);
    if (res.kind !== "ok" && res.kind !== "revoked") return { ok: false, error: res.error };
    await forget(null);
    await changed();
    return { ok: true };
  });

  return { tick, status, pair, saveCredential, disconnectLocal, revoke };
}
