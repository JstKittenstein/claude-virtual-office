import { HEARTBEAT_INTERVAL_MS, type HeartbeatRequest } from "../../../packages/contracts/src/index.ts";
import type { ProfileState } from "./aggregate.ts";
import { post, type ApiResult } from "./api.ts";

export interface Credential { apiBase: string; deviceId: string; deviceToken: string; }
export interface Link {
  lastAttemptAt: number; lastSuccessAt: number | null; lastSentStatus: "working" | "idle" | null;
  nextAllowedAt: number; intervalMs: number; failures: number;
  connection: "waiting" | "ok" | "retrying" | "revoked" | "rejected";
  error: string | null;
}
export const initialLink = (): Link => ({ lastAttemptAt: 0, lastSuccessAt: null, lastSentStatus: null,
  nextAllowedAt: 0, intervalMs: HEARTBEAT_INTERVAL_MS, failures: 0, connection: "waiting", error: null });

/** Maks 30 dtk supaya masih ada kesempatan sebelum timeout server 60 dtk. */
export const backoffMs = (failures: number) => Math.min(30_000, 2_000 * 2 ** (failures - 1));
const clamp = (n: number) => Number.isFinite(n) ? Math.min(30_000, Math.max(5_000, n)) : HEARTBEAT_INTERVAL_MS;

/** Token hanya boleh dikirim ke project Supabase (https) atau localhost untuk development. */
export function parseApiBase(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    const ok = (u.protocol === "https:" && u.hostname.endsWith(".supabase.co")) ||
      (u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1"));
    return ok && !u.username && !u.password ? u.origin : null;
  } catch { return null; }
}

export function isDue(link: Link, status: "working" | "idle", now: number): boolean {
  if (link.connection === "revoked" || link.connection === "rejected" || now < link.nextAllowedAt) return false;
  if (link.connection === "retrying") return true;
  return status !== link.lastSentStatus || now - link.lastAttemptAt >= link.intervalMs;
}

/** Status koneksi setelah gagal. Dipakai heartbeat dan presence. */
export function failedLink(link: Link, res: Exclude<ApiResult, { kind: "ok" }>, now: number): Link {
  const base = { ...link, lastAttemptAt: now, error: res.error };
  if (res.kind !== "retry") return { ...base, connection: res.kind };
  const failures = link.failures + 1;
  // Jam PC salah tidak akan sembuh dalam hitungan detik.
  const floor = res.error === "CLOCK_SKEW" ? 30_000 : res.retryAfterMs;
  return { ...base, failures, connection: "retrying", nextAllowedAt: now + Math.max(backoffMs(failures), floor) };
}

/** Tidak ada antrean: heartbeat adalah status terkini, yang lama tidak diulang. */
export async function tickHeartbeat(cred: Credential, link: Link, state: ProfileState,
  now: number, fetcher: typeof fetch = fetch): Promise<Link> {
  if (state !== "working" && state !== "idle") return { ...link, lastSentStatus: null };
  if (!isDue(link, state, now)) return link;
  const body: HeartbeatRequest = { device_id: cred.deviceId, status: state, detected_at: new Date(now).toISOString() };
  const res = await post(cred.apiBase, "heartbeat", body, cred.deviceToken, fetcher);
  if (res.kind !== "ok") return failedLink(link, res, now);
  return { ...link, lastAttemptAt: now, lastSuccessAt: now, lastSentStatus: state, failures: 0, nextAllowedAt: 0,
    intervalMs: clamp(Number(res.data.next_heartbeat_ms)), connection: "ok", error: null };
}
