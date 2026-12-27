/** Satu pintu untuk semua request ke Edge Function. Kontrak: supabase/API.md. */
export type ApiResult =
  | { kind: "ok"; data: Record<string, unknown> }
  /** Server menyatakan credential device tidak berlaku. Credential lokal harus dihapus. */
  | { kind: "revoked"; error: "UNAUTHORIZED" | "DEVICE_REVOKED" }
  /** Request ditolak dan tidak boleh diulang apa adanya. */
  | { kind: "rejected"; error: string }
  | { kind: "retry"; error: string; retryAfterMs: number };

export async function post(apiBase: string, path: string, body: unknown, token: string | null,
  fetcher: typeof fetch): Promise<ApiResult> {
  try {
    const res = await fetcher(`${apiBase}/functions/v1/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
      redirect: "error",
    });
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (res.ok && data?.success === true) return { kind: "ok", data };
    const error = typeof data?.error === "string" ? data.error : `HTTP_${res.status}`;
    // Hanya kode dari kontrak yang boleh menghapus credential. 401 dari gateway/proxy (tanpa kode) diulang.
    if ((res.status === 401 && error === "UNAUTHORIZED") || (res.status === 403 && error === "DEVICE_REVOKED"))
      return { kind: "revoked", error: error as "UNAUTHORIZED" | "DEVICE_REVOKED" };
    if (res.status === 400) return { kind: "rejected", error };
    return { kind: "retry", error, retryAfterMs: (Number(res.headers.get("Retry-After")) || 0) * 1000 };
  } catch { return { kind: "retry", error: "NETWORK", retryAfterMs: 0 }; }
}
