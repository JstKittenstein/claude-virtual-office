/**
 * Handler Edge Function ASLI + migration SQL ASLI di PostgreSQL lokal (lihat backend.sh).
 * Yang diganti: Deno.serve dan PostgREST (rpc lewat psql). Tidak pernah menyentuh Supabase.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import * as h from "../../../supabase/functions/_shared/handlers.ts";

const run = promisify(execFile);
const psql = async (sql: string) =>
  (await run("psql", [...process.env.CVO_PSQL!.split(" "), "-v", "ON_ERROR_STOP=1", "-tAqc", sql])).stdout.trim();
const lit = (v: unknown) => v === null ? "null" : `'${String(v).replaceAll("'", "''")}'`;
const ADMIN = "00000000-0000-0000-0000-0000000000e1";

export async function realBackend() {
  const deps: h.Deps = {
    allowedOrigin: "*",
    getUserId: async (t) => (t === "admin" ? ADMIN : null),
    rpc: async (fn, args) => {
      const list = Object.entries(args).map(([k, v]) => `${k} => ${lit(v)}`).join(", ");
      return JSON.parse(await psql(`select to_jsonb(public.${fn}(${list}))`));
    },
  };
  const routes: Record<string, (r: Request) => Promise<Response>> = {
    "pair-device": h.pairDevice(deps), heartbeat: h.heartbeat(deps), presence: h.presence(deps),
    "revoke-device": h.revokeDevice(deps),
  };
  await psql(`insert into auth.users values ('${ADMIN}'); insert into app_admins values ('${ADMIN}')`);
  const [id, name, desk] = (await psql("select id, name, desk_number from employees where desk_number=5")).split("|");
  const create = h.createPairingCode(deps);
  const newCode = async () => {
    const res = await create(new Request("http://local", { method: "POST",
      headers: { Authorization: "Bearer admin" }, body: JSON.stringify({ employee_id: id }) }));
    return (await res.json()).code as string;
  };
  return {
    employee: { id: id!, name: name!, desk_number: Number(desk) },
    newCode,
    expiredCode: async () => {
      const code = await newCode();
      await psql("update pairing_codes set expires_at = clock_timestamp() - interval '1 second' where used_at is null and invalidated_at is null");
      return code;
    },
    status: () => psql(`select status from employee_status where employee_id='${id}'`),
    revoke: async () => { await psql(`select revoke_device(id, '${ADMIN}', null) from extension_devices where is_active`); },
    async handle(path: string, auth: string | undefined, body: string) {
      const res = await routes[path]!(new Request("http://local", { method: "POST",
        headers: auth ? { Authorization: auth } : {}, body }));
      return { status: res.status, body: await res.text() };
    },
  };
}
