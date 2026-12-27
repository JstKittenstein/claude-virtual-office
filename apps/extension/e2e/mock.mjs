/** Tiruan supabase/API.md, secukupnya untuk e2e. */
export function mockBackend() {
  const employee = { id: "e1", name: "Karyawan Uji", desk_number: 5 };
  const codes = new Map(); const expired = new Set(); let token = null, n = 0, current = "offline";
  const reply = (status, body) => ({ status, body: JSON.stringify(body) });
  const fail = (status, error) => reply(status, { success: false, error });
  const make = () => "ABCD234" + "ABCDEFGH"[n++];
  return {
    employee,
    newCode: async () => { const c = make(); codes.set(c, true); return c; },
    expiredCode: async () => { const c = make(); expired.add(c); return c; },
    revoke: async () => { token = null; current = "offline"; },
    status: async () => current,
    async handle(path, auth, body) {
      if (path === "pair-device") {
        const { code } = JSON.parse(body);
        if (!codes.delete(code)) return fail(400, "INVALID_OR_EXPIRED_CODE");
        token = "cvo_dev_mock" + n++;
        return reply(200, { success: true, device_id: "d1", device_token: token, employee, heartbeat_interval_ms: 15000 });
      }
      if (!token || auth !== `Bearer ${token}`) return fail(403, "DEVICE_REVOKED");
      if (path === "revoke-device") token = null;
      current = path === "heartbeat" ? JSON.parse(body).status : "offline";
      return reply(200, { success: true, server_time: new Date().toISOString(), next_heartbeat_ms: 15000 });
    },
  };
}
