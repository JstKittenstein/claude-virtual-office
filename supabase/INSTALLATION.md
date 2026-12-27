# Instalasi

Jalankan dari root repo. Butuh Supabase CLI. Ref project: `cyxfigtaqhezhbmvmxuy` (claude-virtual-office).

## 1. Migration dan functions
```bash
supabase login
supabase link --project-ref cyxfigtaqhezhbmvmxuy
supabase db push --dry-run      # produksi sudah terpasang: tidak boleh ada migration tertunda
supabase db push
supabase functions deploy       # 5 functions, verify_jwt=false dari config.toml
```
Urutan migration (otomatis mengikuti nama file):
1. `..000100_schema.sql`
2. `..000200_lifecycle.sql`
3. `..000300_security.sql`
4. `..000400_realtime.sql`
5. `..000500_cron.sql` (mengaktifkan `pg_cron`)
6. `..000600_seed_employees.sql` (8 employee)

Jangan jalankan isi `tests/` di Supabase.

## 2. Akun admin
1. Dashboard → Authentication → matikan **Allow new users to sign up**.
2. Authentication → Users → Add user (centang auto confirm).
3. SQL Editor:
```sql
insert into public.app_admins (user_id)
select id from auth.users where email = 'EMAIL_LO';
```

## 3. Environment variables dan secrets
| Nama | Diisi di | Keterangan |
|---|---|---|
| `SUPABASE_URL` | otomatis di Edge Functions | |
| `SUPABASE_SECRET_KEYS` | otomatis | pastikan ada secret key bernama `default` di Settings → API Keys |
| `SUPABASE_SERVICE_ROLE_KEY` | otomatis, hanya project lama | fallback |
| `ALLOWED_ORIGIN` | opsional: `supabase secrets set ALLOWED_ORIGIN=<URL Vercel>` | default `*` |
| `NEXT_PUBLIC_SUPABASE_URL` | Vercel / `apps/web/.env.local` | URL project |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Vercel / `apps/web/.env.local` | isi dengan **publishable** key |

Secret key tidak boleh masuk ke web atau extension.

## 4. Verifikasi
```sql
select jobname, schedule, active from cron.job;                       -- 2 job
select status, return_message from cron.job_run_details
 order by start_time desc limit 3;                                    -- succeeded
select tablename from pg_publication_tables
 where pubname = 'supabase_realtime';                                 -- employee_status
select count(*) from public.employee_status;                          -- 8
```
```bash
curl -i -X POST https://cyxfigtaqhezhbmvmxuy.supabase.co/functions/v1/pair-device \
  -d '{"code":"AAAAAAAA"}'   # harapan: 400 INVALID_OR_EXPIRED_CODE
```
Lalu jalankan Security Advisor di dashboard.

## Jika perlu mematikan cepat
`select cron.unschedule('cvo-expire-stale-devices');` menghentikan job offline. Perubahan schema dibetulkan lewat migration baru, bukan mengedit yang sudah di-push.
