# Report — Backend (`supabase/`)

Peran Gemini di kontrak sekarang dikerjakan Claude.
status: sudah di-deploy ke produksi (lihat TEST_RESULTS.md).

## Audit
Repo belum punya `supabase/` atau `packages/contracts/`. Database project kosong (0 tabel, 0 migration).

## Blocker integrasi
**Web belum punya login.** `apps/web` membaca dengan key publik tanpa sesi. Kontrak melarang public access, jadi akses anonim ditolak (`permission denied`). Web perlu halaman login Supabase Auth; query dan Realtime yang ada akan memakai sesi itu otomatis.

## Keputusan
- Tabel tambahan `app_admins`: hanya admin terdaftar yang bisa membaca, bukan sembarang user login.
- Kolom tambahan: `last_detected_at`, `revoked_at` (device), `invalidated_at` (kode pairing).
- Token device 256 bit, hanya hash SHA-256 disimpan.
- Offline ditentukan server: pg_cron tiap 10 detik, ditambah pengecekan saat heartbeat jika cron terlewat.
- Field kontrak V2 yang sudah ada tidak diubah.

## Menunggu web
1. Login.
2. UI pairing dan revoke (lihat API.md).
3. `employee_status` berubah tiap 15 detik per device (last_seen), dan adapter saat ini refetch 3 query per event. Sebaiknya pakai payload event, refetch log hanya saat status berubah.

## Menunggu extension
1. Implementasi API.md; usulkan `packages/contracts` dari `functions/_shared/contracts.ts`.
2. Timer MV3: `chrome.alarms` minimum 30 detik dan tab background di-throttle. Interval 15 detik harus diuji nyata.
3. Jika status tidak bisa dipastikan, jangan kirim heartbeat (server jadi offline setelah 60 detik).

## Known limitations
- Token di Chrome storage bisa diambil oleh orang yang menguasai mesin; mitigasinya revoke.
- `pair-device` tanpa rate limit. Ruang kode 32^8 dan umur 10 menit membuat tebakan sangat tidak praktis, tapi request spam tetap bisa memakan kuota.
- `ALLOWED_ORIGIN` default `*` (autentikasi pakai bearer token, bukan cookie).
- `activity_logs` tidak punya retensi.
- Nomor meja unik juga untuk employee nonaktif.
- Retry dengan `detected_at` mundur lebih dari 60 detik dianggap koreksi jam, bukan duplikat.
