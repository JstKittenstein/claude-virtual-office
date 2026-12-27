# API v1

Base: `https://cyxfigtaqhezhbmvmxuy.supabase.co/functions/v1`
Semua endpoint `POST`, JSON, body maks 2 KB. Field tak dikenal **ditolak**.
Tipe TypeScript: `functions/_shared/contracts.ts`.

| Endpoint | Authorization: Bearer | Request | Response 200 |
|---|---|---|---|
| `/create-pairing-code` | access token user admin | `{employee_id}` | `{success, code:"XXXX-XXXX", expires_at}` |
| `/pair-device` | tidak ada | `{code, device_name?}` | `{success, device_id, device_token, employee:{id,name,desk_number}, heartbeat_interval_ms:15000}` |
| `/heartbeat` | device token | `{device_id, status:"working"\|"idle", detected_at}` | `{success, server_time, next_heartbeat_ms:15000}` |
| `/presence` | device token | `{device_id, event:"no_eligible_tab", detected_at}` | `{success, server_time}` |
| `/revoke-device` | device token (diri sendiri) atau token admin | `{device_id}` | `{success}` |

Error: `{ "success": false, "error": "<CODE>" }`

| HTTP | error | Tindakan client |
|---|---|---|
| 400 | INVALID_REQUEST | bug client, jangan retry |
| 400 | INVALID_OR_EXPIRED_CODE | minta kode baru |
| 401 | UNAUTHORIZED | extension: hapus credential, pair ulang. Web: login ulang |
| 403 | DEVICE_REVOKED | hapus credential, pair ulang |
| 403 | FORBIDDEN | user bukan admin |
| 404 | EMPLOYEE_NOT_FOUND, DEVICE_NOT_FOUND | refresh data |
| 405 | METHOD_NOT_ALLOWED | gunakan POST |
| 422 | CLOCK_SKEW | jam PC beda > 5 menit dari server |
| 500 | INTERNAL_ERROR | retry dengan backoff |

## Perilaku
- Kode pairing: 8 karakter, berlaku 10 menit, sekali pakai. Kode baru membatalkan yang lama. Input boleh huruf kecil, spasi, atau strip.
- Pairing ulang otomatis mencabut device lama milik employee itu.
- `detected_at`: ISO 8601 UTC berakhiran `Z`. Retry atau pesan yang datang terlambat dibalas sukses tanpa mengubah apa pun.
- Waktu interval memakai jam server.
- Offline: event `no_eligible_tab`, revoke, employee dinonaktifkan, atau 60 detik tanpa heartbeat (terdeteksi dalam 60–70 detik).

## Data untuk dashboard (supabase-js, wajib login sebagai admin)
- `employees`: select, insert, update (`name, avatar, desk_number, is_active`).
- `employee_status`, `activity_logs`: select saja.
- `extension_devices`: select kolom `id, employee_id, device_name, is_active, last_seen, created_at`. `select('*')` akan **ditolak**.
- Realtime: `postgres_changes` pada `public.employee_status`.
- `current_session_started_at`: awal sesi online (idle/working), `null` saat offline.
