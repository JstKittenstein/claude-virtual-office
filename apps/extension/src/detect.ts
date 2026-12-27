import { SELECTORS } from "./selectors.ts";

export type TabState = "working" | "idle" | "unknown";
export interface DomLike { querySelectorAll(selector: string): ArrayLike<unknown>; }

/** Hanya cek keberadaan/visibilitas elemen. Tidak pernah membaca teks halaman. */
export function detectState(dom: DomLike, isVisible: (el: unknown) => boolean): TabState {
  const present = (list: readonly string[]) =>
    list.some((s) => Array.from(dom.querySelectorAll(s)).some(isVisible));
  if (present(SELECTORS.generating)) return "working";
  if (present(SELECTORS.composer)) return "idle";
  return "unknown";
}

/** Chat Claude Web saja. /code (Claude Code), settings, login, dll. tidak dihitung. */
export function isEligibleUrl(raw: string | undefined): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.hostname !== "claude.ai") return false;
    return u.pathname === "/" || /^\/(new|chat|project)(\/|$)/.test(u.pathname);
  } catch { return false; }
}
