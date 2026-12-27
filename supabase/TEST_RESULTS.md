# Hasil tes (27 Des 2026, lokal)

Perintah: `tests/run_local.sh`. Lingkungan: PostgreSQL 16 + pg_cron, PostgREST 12.2.3, Deno 2.9.10, stub untuk `auth` dan role Supabase.

| Kelompok | Hasil |
|---|---|
| Migration 1–6 pada database kosong; re-run migration 4–6 | lolos |
| Tes database: pairing, auth, validasi, transisi, retry, presence, stale, revoke, RLS | 48 PASS, 0 FAIL |
| 40 heartbeat paralel: satu interval terbuka, tanpa overlap | 2 PASS |
| pg_cron asli mengubah status jadi offline, interval ditutup di last_seen + 60 s | PASS |
| Handler test | 7 lolos |
| End-to-end HTTP (handler → PostgREST → Postgres) | 1 lolos |
| `deno check` | lolos |

## Belum dites
- Apa pun di project Supabase asli. **Tidak ada migration atau deploy yang dijalankan**; project hanya dibaca (daftar tabel, migration, extension).
- Postgres 17 (versi project), Supabase Auth asli, pengiriman event Realtime, gateway Edge Functions, `supabase db push`.
- Integrasi dengan web dan extension.

## Produksi (cyxfigtaqhezhbmvmxuy, 27 Des 2026)
Keterangan di atas soal "belum di-deploy" sudah tidak berlaku. 6 migration terpasang, 5 function ACTIVE.
Lolos lewat endpoint asli: pair, kode expired/reuse, heartbeat, device_id salah, status invalid,
offline 60 s, reconnect, presence, revoke (self), 403 setelah revoke, 401 tanpa auth.
RLS (transaksi rollback): admin membaca, non-admin 0 baris, anon ditolak.
Belum diuji: create-pairing-code dan revoke oleh admin asli, pengiriman event Realtime.
Nama file migration disamakan dengan versi di produksi.

Update: admin terdaftar di app_admins dan data QA di meja 8 sudah dibersihkan.
Uji admin (create-pairing-code, revoke) dan Realtime: jalankan tools/admin-test.html (belum dijalankan).
