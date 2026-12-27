# TEST RESULTS (2026-12-27)

## Environment
Linux (bukan Windows), Node 22.24.0, npm 10.9.9, Playwright 1.63.0 Chromium headless.
Base: `main` @ dc57764.

## Commands
| Command | Result | Notes |
|---|---|---|
| npm run typecheck | PASS | |
| npm test | PASS | 9/9 |
| npm run build | PASS | |
| node e2e/run.mjs | PASS | 15/15 |

## Skenario e2e (halaman claude.ai TIRUAN, server heartbeat TIRUAN)
PASS: idle; working dari satu dari dua tab; heartbeat berkala saat tab di belakang; kembali idle;
server 500 lalu retry; pulih; selector hilang menjadi unknown tanpa heartbeat; semua tab ditutup
tanpa heartbeat; payload tanpa isi halaman; reconnect; 401 berhenti; disconnect.

## NOT RUN
- Claude Web asli / akun login (tidak ada akses). **Akurasi deteksi belum diketahui.**
- Google Chrome di Windows, termasuk `npm run build` di Windows.
- Throttling/freeze tab background jangka panjang, Memory Saver, sleep/resume PC.
- Service worker dimatikan paksa lalu dibangunkan alarm.
- Backend Supabase asli, CORS asli, pairing, presence, revoke.
- Beberapa Chrome Profile sekaligus.
