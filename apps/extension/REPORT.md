# REPORT

- Developer: Claude. Modul: `apps/extension/`. Tanggal: 2026-12-27. Versi 0.2.0.
- Status: **pairing, presence, dan revoke selesai dan diuji lokal. Belum diuji di Claude Web asli
  maupun project Supabase yang di-deploy.**

## Ditambahkan
- **Pairing** di popup lewat `pair-device`; menampilkan nama karyawan, nomor meja, nama device.
- **Presence**: `no_eligible_tab` setelah tab eligible terakhir hilang (ditutup, discarded, atau pindah
  ke halaman tidak eligible), dengan masa tenggang 2 dtk. Timeout server 60 dtk tetap jadi cadangan.
- **Revoke**: 401 `UNAUTHORIZED` / 403 `DEVICE_REVOKED` menghapus credential dan meminta pair ulang.
  Popup membedakan "Cabut device di server" (`revoke-device`) dan "Hapus dari browser ini saja".
- **Lifecycle MV3**: state di `storage.session`, semua perubahan lewat satu antrean, event beruntun
  digabung, alarm tidak di-reset tiap worker bangun.

## Keputusan teknis
- 401/403 tanpa kode kontrak (mis. dari gateway) diulang, **tidak** menghapus credential.
- 400 pada heartbeat/presence menghentikan pengiriman (API.md: jangan retry). 422 `CLOCK_SKEW`
  diulang paling cepat 30 dtk.
- Kode pairing tidak pernah diulang otomatis.
- Credential di `chrome.storage.local` dengan `TRUSTED_CONTEXTS`: tidak bisa dibaca content script
  dan tidak dikirim ke popup. **Tidak dienkripsi**; siapa pun dengan akses ke profil Chrome bisa membacanya.
- Token dan kode hanya dikirim ke `*.supabase.co` (https) atau localhost.

## Kontrak
- `packages/contracts` **tidak diubah**. Tipe pairing/presence/revoke diimpor type-only dari
  `supabase/functions/_shared/contracts.ts` (sumber menurut API.md).
- `packages/contracts/src/proposed.ts` sudah usang (kode error berbeda, tanpa `success` /
  `heartbeat_interval_ms`). Perlu dihapus atau disinkronkan lewat change control.

## Ketidakcocokan API
Tidak ada yang memblokir. Keterbatasan: server memberi satu kode `INVALID_OR_EXPIRED_CODE` untuk kode
salah, kedaluwarsa, dan bekas, jadi popup tidak bisa membedakannya (disengaja di server).

## Risiko / batasan
- **Selector belum divalidasi** (tidak berubah). Idle palsu masih mungkin.
- Revoke baru diketahui saat extension mengirim sesuatu; tanpa tab Claude, popup masih tampak terhubung.
- Satu employee hanya punya satu device aktif: pairing profil/PC kedua mencabut yang pertama.
- Kalau respons `pair-device` hilang (jaringan/worker mati), kode sudah terpakai; minta kode baru.
- Menutup seluruh Chrome: event presence tidak dijamin terkirim; Offline lewat timeout server.
- Tab `unknown` tidak mengirim heartbeat, jadi server menampilkan Offline setelah 60 dtk.
- Belum ada lockfile.
