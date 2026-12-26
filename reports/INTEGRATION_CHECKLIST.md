# PROJECT OWNER — INTEGRATION CHECKLIST

## Sebelum memasukkan deliverable
- [ ] Pastikan paket berasal dari AI dan modul yang benar.
- [ ] Baca REPORT, CHANGELOG, INSTALLATION, TEST_RESULTS.
- [ ] Periksa apakah ada file existing yang akan tertimpa.
- [ ] Pastikan perubahan API/schema mengikuti contract.
- [ ] Pastikan tidak ada secret/token/password di source atau laporan.

## Integrasi frontend (ChatGPT)
- [ ] Salin file ke `apps/web/`.
- [ ] Periksa env vars.
- [ ] Install dependency sesuai lockfile.
- [ ] Jalankan lint/typecheck/test/build.
- [ ] Pastikan mock data tidak aktif di production.

## Integrasi extension (Claude)
- [ ] Salin file ke `apps/extension/`.
- [ ] Build extension.
- [ ] Load unpacked extension di Chrome Profile uji.
- [ ] Uji pairing.
- [ ] Uji beberapa tab Claude Web.
- [ ] Uji Working/Idle dan no-tab behavior.
- [ ] Pastikan tidak ada data prompt/response yang dikirim.

## Integrasi backend (Gemini)
- [ ] Review semua SQL migration sebelum dijalankan.
- [ ] Backup/cek project Supabase yang benar.
- [ ] Jalankan migration sesuai urutan.
- [ ] Set secrets/env vars melalui tempat yang tepat.
- [ ] Deploy Edge Functions.
- [ ] Pastikan RLS aktif dan diuji.
- [ ] Uji pairing code expired/reused.
- [ ] Uji heartbeat, revoked token, dan stale timeout.
- [ ] Uji Realtime.
- [ ] Jangan pernah memasukkan Service Role key ke frontend/extension.

## Integrasi end-to-end
- [ ] Pair satu employee.
- [ ] Verifikasi Idle.
- [ ] Mulai generation dan verifikasi Working.
- [ ] Selesaikan generation dan verifikasi Idle.
- [ ] Tutup tab terakhir dan uji Offline.
- [ ] Tutup browser dan uji timeout.
- [ ] Reopen dan verifikasi reconnect.
- [ ] Uji beberapa Chrome Profiles.
- [ ] Push hasil yang sudah lolos review ke GitHub.
