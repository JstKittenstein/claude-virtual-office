import type { TabState } from "./detect.ts";

export type ProfileState = TabState | "no_tab";

/** unknown mengalahkan idle: tab yang tak terbaca bisa saja sedang generating. */
export function aggregate(states: readonly TabState[]): ProfileState {
  if (states.includes("working")) return "working";
  if (states.includes("unknown")) return "unknown";
  return states.length ? "idle" : "no_tab";
}

/** working -> idle baru diterima setelah 2 probe berturut-turut (anti kedip antar langkah). */
export interface Stabilizer { current: ProfileState; idleStreak: number; }
export function stabilize(prev: Stabilizer, next: ProfileState): Stabilizer {
  if (prev.current === "working" && next === "idle" && prev.idleStreak < 1)
    return { current: "working", idleStreak: prev.idleStreak + 1 };
  return { current: next, idleStreak: 0 };
}
