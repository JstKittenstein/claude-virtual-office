# REPORT

- Developer: Claude. Modul: `apps/extension/`, `packages/contracts/`. Tanggal: 2026-12-27.
- Status: **Partial**. Monitoring dan heartbeat selesai dan diuji dengan tiruan; pairing terblokir;
  selector belum divalidasi.

## Keputusan teknis
- Service worker yang mem-probe tab tiap 3 dtk, karena timer content script di tab background di-throttle.
  Alarm 30 dtk sebagai cadangan kalau worker mati.
- Working = tombol stop/indikator streaming terlihat. Idle = composer terlihat tanpa itu. Selain itu unknown.
- Multi-tab: ada working = working; ada unknown = unknown; sisanya idle. Tab discarded tidak dihitung.
- Working ke Idle butuh dua probe.
- Eligible hanya `/`, `/new`, `/chat/*`, `/project/*`; `/code` dikecualikan.
- Tanpa antrean retry. Backoff 2 sampai 30 dtk; 429 menghormati Retry-After; 401/403 berhenti.
- Credential di `chrome.storage.local`, tidak bisa dibaca content script. Token hanya dikirim ke
  `*.supabase.co` (https) atau localhost.
- Permission: `alarms`, `storage`, `scripting`, host `claude.ai` dan `*.supabase.co`.
- Belum ada lockfile di repo root. Kontrak mengusulkan pnpm; package manager belum diputuskan,
  jadi lockfile npm tidak disertakan.

## Endpoint/schema
- Dipakai: `POST /functions/v1/heartbeat` (kontrak V2 §12).
- Usulan, TIDAK dipanggil: create-pairing-code, pair-device, presence, revoke-device
  (`packages/contracts/src/proposed.ts`).

## Menunggu Gemini
Schema pairing, presence, revoke; jawaban `packages/contracts/REVIEW_NOTES.md`; `verify_jwt` dan CORS.

## Menunggu ChatGPT
Ganti tipe lokal `apps/web/src/lib/domain.ts` dengan `@cvo/contracts`; UI pembuatan kode pairing.

## Belum selesai
Pairing client, nama karyawan di popup, event no-tab, revoke di server, validasi selector.

## Risiko
- **Idle palsu**: kalau selector stop salah tapi composer cocok, generation terbaca Idle.
  Kode tidak bisa mendeteksi ini sendiri; hanya validasi live yang bisa.
- Unknown tidak mengirim heartbeat, jadi server akan menampilkan Offline setelah 60 dtk.
- Tab terakhir ditutup: sampai presence tersedia, Offline baru muncul lewat timeout 60 dtk.
- "Putuskan" hanya menghapus credential lokal; token tetap aktif sampai dicabut di server.

## Pernyataan akurasi
Dijalankan: lihat TEST_RESULTS.md. Tidak ada yang di-push, di-deploy, atau diuji di Claude Web asli.
