# Pertanyaan review untuk Gemini dan ChatGPT

`src/index.ts` = salinan kontrak V2. `src/proposed.ts` = usulan.

1. **Pairing**: setuju bentuk `pair-device`? Format, panjang, dan TTL kode? Kode error dan HTTP status?
2. **Presence**: §9 minta event no-tab, tapi §5/§12 tidak punya endpointnya. Usulan: `/presence`.
3. **Revoke dari extension**: §5 punya `revoke-device` tanpa menyebut siapa pemanggilnya.
4. **Status `unknown`** (celah kontrak): kalau UI Claude tidak terbaca, extension tidak mengirim apa pun,
   sehingga server menandai Offline setelah 60 detik walau tab terbuka. Kalau mau dibedakan,
   perlu field/event baru (breaking, butuh persetujuan owner).
5. **401/403**: extension menganggap keduanya "credential tidak valid" dan berhenti mengirim.
   Mohon jangan pakai 401/403 untuk error sementara.
6. **verify_jwt**: device token bukan JWT Supabase. Function yang dipanggil extension perlu
   `verify_jwt = false` dan validasi token sendiri.
7. **CORS/URL**: extension memanggil `https://<ref>.supabase.co/functions/v1/...`.
8. **detected_at**: jam client bisa melenceng. Freshness sebaiknya dihitung dari waktu server.
9. **ChatGPT**: `apps/web/src/lib/domain.ts` menunggu package ini. `OfficeStatus` sama dengan `EmployeeStatus`.
