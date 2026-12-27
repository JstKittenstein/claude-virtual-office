import type { ErrorCode } from "./contracts.ts";

export interface Deps {
  /** Calls a Postgres function with the server secret key. Throws on transport/DB error. */
  rpc(fn: string, args: Record<string, unknown>): Promise<Record<string, unknown>>;
  /** Returns the user id for a valid Supabase Auth access token, otherwise null. */
  getUserId(accessToken: string): Promise<string | null>;
  allowedOrigin: string;
}

export const HEARTBEAT_INTERVAL_MS = 15_000;
const TOKEN_PREFIX = "cvo_dev_";
const TOKEN_RE = /^cvo_dev_[A-Za-z0-9_-]{43}$/;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 symbols: no I O 0 1
const CODE_RE = new RegExp(`^[${CODE_ALPHABET}]{8}$`);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_UTC_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$/;
const MAX_BODY = 2048;

const STATUS: Record<ErrorCode, number> = {
  INVALID_REQUEST: 400, INVALID_OR_EXPIRED_CODE: 400, UNAUTHORIZED: 401,
  DEVICE_REVOKED: 403, FORBIDDEN: 403, EMPLOYEE_NOT_FOUND: 404, DEVICE_NOT_FOUND: 404,
  METHOD_NOT_ALLOWED: 405, CLOCK_SKEW: 422, INTERNAL_ERROR: 500,
};

class ApiError extends Error {
  constructor(public code: ErrorCode) { super(code); }
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function newPairingCode(): string {
  // 256 is a multiple of 32, so masking is unbiased
  return [...crypto.getRandomValues(new Uint8Array(8))].map((b) => CODE_ALPHABET[b & 31]).join("");
}

export function newDeviceToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return TOKEN_PREFIX + btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

/** Strict body parsing: unknown fields are rejected, so extra data is never accepted. */
async function readBody(req: Request, required: string[], optional: string[] = []) {
  const text = await req.text();
  if (text.length > MAX_BODY) throw new ApiError("INVALID_REQUEST");
  let body: unknown;
  try { body = JSON.parse(text); } catch { throw new ApiError("INVALID_REQUEST"); }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new ApiError("INVALID_REQUEST");
  }
  const record = body as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.some((k) => !required.includes(k) && !optional.includes(k)) ||
      required.some((k) => typeof record[k] !== "string")) {
    throw new ApiError("INVALID_REQUEST");
  }
  return record;
}

function match(value: unknown, re: RegExp): string {
  if (typeof value !== "string" || !re.test(value)) throw new ApiError("INVALID_REQUEST");
  return value;
}

function timestamp(value: unknown): string {
  const text = match(value, ISO_UTC_RE);
  if (Number.isNaN(Date.parse(text))) throw new ApiError("INVALID_REQUEST");
  return text;
}

const bearer = (req: Request) =>
  /^Bearer (\S+)$/.exec(req.headers.get("authorization") ?? "")?.[1] ?? null;

function deviceToken(req: Request): string {
  const token = bearer(req);
  if (!token || !TOKEN_RE.test(token)) throw new ApiError("UNAUTHORIZED");
  return token;
}

async function adminId(req: Request, deps: Deps): Promise<string> {
  const token = bearer(req);
  const id = token ? await deps.getUserId(token) : null;
  if (!id) throw new ApiError("UNAUTHORIZED");
  return id; // admin membership is checked inside the SQL function
}

async function call(deps: Deps, fn: string, args: Record<string, unknown>) {
  const result = await deps.rpc(fn, args);
  if (typeof result.error === "string") throw new ApiError(result.error as ErrorCode);
  return result;
}

type Route = (req: Request, deps: Deps) => Promise<Record<string, unknown>>;

function serve(name: string, route: Route) {
  return (deps: Deps) => async (req: Request): Promise<Response> => {
    const headers = {
      "Access-Control-Allow-Origin": deps.allowedOrigin,
      "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Cache-Control": "no-store",
    };
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
    try {
      if (req.method !== "POST") throw new ApiError("METHOD_NOT_ALLOWED");
      return Response.json({ success: true, ...(await route(req, deps)) }, { headers });
    } catch (err) {
      const code: ErrorCode = err instanceof ApiError && err.code in STATUS ? err.code : "INTERNAL_ERROR";
      // never log bodies, tokens or codes
      if (code === "INTERNAL_ERROR") {
        console.error(JSON.stringify({ fn: name, error: err instanceof Error ? err.message : "unknown" }));
      }
      return Response.json({ success: false, error: code }, { status: STATUS[code], headers });
    }
  };
}

export const heartbeat = serve("heartbeat", async (req, deps) => {
  const token = deviceToken(req);
  const body = await readBody(req, ["device_id", "status", "detected_at"]);
  await call(deps, "record_heartbeat", {
    p_device_id: match(body.device_id, UUID_RE),
    p_status: match(body.status, /^(working|idle)$/),
    p_detected_at: timestamp(body.detected_at),
    p_token_hash: await sha256Hex(token),
  });
  return { server_time: new Date().toISOString(), next_heartbeat_ms: HEARTBEAT_INTERVAL_MS };
});

export const presence = serve("presence", async (req, deps) => {
  const token = deviceToken(req);
  const body = await readBody(req, ["device_id", "event", "detected_at"]);
  match(body.event, /^no_eligible_tab$/);
  await call(deps, "record_no_eligible_tab", {
    p_device_id: match(body.device_id, UUID_RE),
    p_detected_at: timestamp(body.detected_at),
    p_token_hash: await sha256Hex(token),
  });
  return { server_time: new Date().toISOString() };
});

export const createPairingCode = serve("create-pairing-code", async (req, deps) => {
  const admin = await adminId(req, deps);
  const body = await readBody(req, ["employee_id"]);
  const code = newPairingCode();
  const result = await call(deps, "create_pairing_code", {
    p_admin_id: admin,
    p_employee_id: match(body.employee_id, UUID_RE),
    p_code_hash: await sha256Hex(code),
  });
  return { code: `${code.slice(0, 4)}-${code.slice(4)}`, expires_at: result.expires_at };
});

export const pairDevice = serve("pair-device", async (req, deps) => {
  const body = await readBody(req, ["code"], ["device_name"]);
  const code = match((body.code as string).replace(/[\s-]/g, "").toUpperCase(), CODE_RE);
  let name: string | null = null;
  if (body.device_name !== undefined && body.device_name !== null) {
    if (typeof body.device_name !== "string" || body.device_name.length > 80) {
      throw new ApiError("INVALID_REQUEST");
    }
    name = body.device_name.trim() || null;
  }
  const token = newDeviceToken();
  const result = await call(deps, "redeem_pairing_code", {
    p_code_hash: await sha256Hex(code),
    p_token_hash: await sha256Hex(token),
    p_device_name: name,
  });
  return {
    device_id: result.device_id,
    device_token: token,
    employee: result.employee,
    heartbeat_interval_ms: HEARTBEAT_INTERVAL_MS,
  };
});

export const revokeDevice = serve("revoke-device", async (req, deps) => {
  const token = bearer(req);
  if (!token) throw new ApiError("UNAUTHORIZED");
  const self = token.startsWith(TOKEN_PREFIX);
  const auth = self
    ? { p_token_hash: await sha256Hex(deviceToken(req)), p_admin_id: null }
    : { p_admin_id: await adminId(req, deps), p_token_hash: null };
  const body = await readBody(req, ["device_id"]);
  await call(deps, "revoke_device", { ...auth, p_device_id: match(body.device_id, UUID_RE) });
  return {};
});
