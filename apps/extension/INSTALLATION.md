# Instalasi (Windows + Google Chrome 120+)

## Cepat: tanpa build
`dist/` sudah disertakan. Buka `chrome://extensions`, aktifkan **Developer mode**,
**Load unpacked**, pilih `apps/extension/dist`. Ulangi di tiap Chrome Profile.

## Build sendiri (Node 22)
    cd apps/extension
    npm install
    npm run typecheck
    npm test
    npm run build
Opsional, uji di Chromium: `npx playwright install chromium` lalu `npm run e2e`.

## Validasi selector (WAJIB sebelum dipercaya)
Selector di `src/selectors.ts` belum pernah diuji di Claude Web asli.
1. Buka chat di claude.ai dan biarkan diam. Klik ikon extension: **Status tab** harus `Idle`.
2. Kirim prompt panjang. Selama menjawab, status harus `Working`. Setelah selesai, kembali `Idle`.
3. Ulangi untuk: jawaban dengan extended thinking, web search / tool, Research, pembuatan artifact,
   percakapan baru dari `/new`, chat di Project, tab di background lebih dari 5 menit, UI bahasa lain.
4. Kalau ada yang salah: saat Claude sedang menjawab, klik **Diagnostik tab aktif**, lalu salin hasilnya.
   Isinya hanya jumlah match selector dan `aria-label`/`data-testid` tombol di area composer.
   Cek dulu sebelum dibagikan.
5. Perbaiki `src/selectors.ts`, isi `validatedOn` dengan tanggal uji, build ulang, klik reload extension.

Selama `validatedOn` masih `null`, popup menampilkan peringatan.

## Menghubungkan ke backend
Pairing belum bisa (menunggu API dari Gemini). Untuk uji heartbeat: popup, **Mode developer**,
isi URL Supabase, device ID, dan device token yang dibuat manual di backend.
Jangan pernah memasukkan Service Role key.
