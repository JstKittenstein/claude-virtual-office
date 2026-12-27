import { HEARTBEAT_INTERVAL_MS, type HeartbeatRequest, type HeartbeatResponse } from "../../../packages/contracts/src/index.ts";
import type { ProfileState } from "./aggregate.ts";

export interface Credential { apiBase: string; deviceId: string; deviceToken: string; }
export interface Link {
  lastAttemptAt: number; lastSuccessAt: number | null; lastSentStatus: "working" | "idle" | null;
  nextAllowedAt: number; intervalMs: number; failures: number;
  connection: "waiting" | "ok" | "retrying" | "unauthorized";
}
export const initialLink = (): Link => ({ lastAttemptAt: 0, lastSuccessAt: null, lastSentStatus: null,
  nextAllowedAt: 0, intervalMs: HEARTBEAT_INTERVAL_MS, failures: 0, connection: "waiting" });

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
  if (link.connection === "unauthorized" || now < link.nextAllowedAt) return false;
  if (link.connection === "retrying") return true;
  return status !== link.lastSentStatus || now - link.lastAttemptAt >= link.intervalMs;
}

/** Tidak ada antrean: heartbeat adalah status terkini, yang lama tidak diulang. */
export async function tickHeartbeat(cred: Credential, link: Link, state: ProfileState,
  now: number, fetcher: typeof fetch = fetch): Promise<Link> {
  if (state !== "working" && state !== "idle") return { ...link, lastSentStatus: null };
  if (!isDue(link, state, now)) return link;
  const body: HeartbeatRequest = { device_id: cred.deviceId, status: state, detected_at: new Date(now).toISOString() };
  const base = { ...link, lastAttemptAt: now };
  const fail = (retryAfterMs = 0): Link => {
    const failures = link.failures + 1;
    return { ...base, failures, connection: "retrying", nextAllowedAt: now + Math.max(backoffMs(failures), retryAfterMs) };
  };
  try {
    const res = await fetcher(`${cred.apiBase}/functions/v1/heartbeat`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cred.deviceToken}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
      redirect: "error",
    });
    if (res.status === 401 || res.status === 403) return { ...base, connection: "unauthorized" };
    if (!res.ok) return fail((Number(res.headers.get("Retry-After")) || 0) * 1000);
    const data = (await res.json()) as HeartbeatResponse;
    if (data?.success !== true) return fail();
    return { ...base, lastSuccessAt: now, lastSentStatus: state, failures: 0, nextAllowedAt: 0,
      intervalMs: clamp(data.next_heartbeat_ms), connection: "ok" };
  } catch { return fail(); }
}
