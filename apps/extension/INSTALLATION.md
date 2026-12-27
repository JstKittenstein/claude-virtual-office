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
1. Admin membuat kode pairing di dashboard (berlaku 10 menit, sekali pakai).
2. Klik ikon extension, masukkan kode, klik **Hubungkan**. URL project sudah terisi (bagian **Server**).
3. Popup menampilkan nama karyawan dan nomor meja.

Satu karyawan hanya punya satu device aktif. Pairing di profil atau PC lain mencabut yang lama.

- **Cabut device di server** (dua klik): token tidak berlaku lagi, status jadi Offline.
- **Hapus dari browser ini saja**: token TETAP aktif di server; cabut lewat dashboard bila perlu.
- Badge `!`: device dicabut (pair ulang) atau server menolak request.

Mode developer (credential manual) masih ada untuk pengujian. Jangan pernah memasukkan Service Role key.

Setelah update dari 0.1.0: klik **Reload** di `chrome://extensions`.

## E2E (opsional)
`npm run e2e` (backend tiruan) atau `npm run e2e:backend` (Ubuntu + root + `postgresql-16`,
`postgresql-16-cron`). `CHROMIUM_PATH` bisa diisi untuk memakai Chromium lain.
