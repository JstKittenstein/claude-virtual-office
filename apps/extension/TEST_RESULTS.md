# TEST RESULTS (2026-12-27)

## Environment
Linux (bukan Windows), Node 22.24.0, PostgreSQL 16 lokal.
Browser E2E: ungoogled-chromium 159.0.8154.112 (build komunitas dari GitHub), headless.
Chromium bawaan sandbox tidak memuat extension (termasuk extension kosong) dan CDN Playwright diblokir.
Base: `main` @ a79c00b.

## Commands
| Command | Result | Notes |
|---|---|---|
| npm run typecheck | PASS | |
| npm test | PASS | 22/22 (9 lama, 13 baru) |
| npm run build | PASS | |
| CHROMIUM_PATH=... npm run e2e | PASS | 31 baris PASS, backend TIRUAN |
| CHROMIUM_PATH=... npm run e2e:backend | PASS | 31 baris PASS, handler + migration SQL ASLI |

`e2e:backend` mengganti `Deno.serve` dan PostgREST (rpc lewat `psql`). Halaman claude.ai TIRUAN.

## Perubahan pada test lama
Test 401 kini memakai body `{"error":"UNAUTHORIZED"}` dan state `revoked` (dulu `unauthorized`).
E2E lama ditulis ulang agar memakai popup.

## Cakupan E2E
Kode salah/kedaluwarsa/bekas; info karyawan; hapus lokal; multi-tab; presence sekali setelah tab
terakhir; navigasi ke halaman tidak eligible; worker dimatikan paksa lalu dibangunkan event tab dan
alarm; revoke dari admin; pair ulang; cabut dari popup; payload hanya field kontrak.

## NOT RUN
- Claude Web asli / akun login. **Akurasi deteksi belum diketahui.**
- Project Supabase yang di-deploy (`cyxfigtaqhezhbmvmxuy`): gateway, Deno runtime, PostgREST, CORS.
- `supabase/tests/run_local.sh` (backend tidak diubah).
- Google Chrome resmi, Windows, `npm run build` di Windows.
- Memory Saver/discard asli, tab frozen, sleep/resume PC, restart browser, update extension.
- Penghentian worker alami oleh Chrome (hanya dipaksa lewat DevTools).
- Beberapa Chrome Profile sekaligus, Incognito.
- Dashboard web menampilkan perubahan status dari extension.
