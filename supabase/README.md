# Claude Virtual Office - Backend (Supabase)

Project ref produksi: `cyxfigtaqhezhbmvmxuy`

## Status
- 6 migration dan 5 Edge Function sudah terpasang di produksi.
- Nama file migration sama dengan versi di produksi. Jangan diganti namanya.
- Uji admin dan Realtime (`tools/admin-test.html`) belum dikonfirmasi lolos.

## Isi
| Folder/file | Fungsi |
|---|---|
| `migrations/` | Schema, lifecycle, RLS, Realtime, cron, seed 8 karyawan |
| `functions/` | 5 Edge Function dan `_shared/` |
| `config.toml` | `verify_jwt = false` (autentikasi dicek di dalam function) |
| `tests/` | Tes lokal (`run_local.sh`) |
| `tools/` | Halaman uji admin dan Realtime |

Dokumen lain: `API.md`, `INSTALLATION.md`.

## Instalasi (project baru, atau memperbarui)
Jalankan dari folder induk `supabase/`:

    supabase login
    supabase link --project-ref <project-ref>
    supabase migration list
    supabase db push --dry-run
    supabase db push
    supabase functions deploy

Untuk produksi di atas, `--dry-run` harus menunjukkan tidak ada migration tertunda.
Jika ada, berhenti dan periksa dulu. Jangan pakai `db reset`.

Admin: buat user di Authentication, matikan pendaftaran publik,
lalu tambahkan `id` user tersebut ke tabel `app_admins`.

## Secret
Jangan commit service role/secret key, password, token perangkat, atau file `.env`.
Publishable key di `tools/admin-test.html` memang bersifat publik.
