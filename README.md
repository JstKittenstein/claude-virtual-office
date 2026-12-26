# Claude Virtual Office — AI Development Workpack

Paket ini mengatur workflow tiga AI yang mengerjakan project secara paralel dan menyerahkan hasil dalam bentuk file. Project owner bertugas mengintegrasikan hasil ke GitHub, menjalankan SQL/migrations dan konfigurasi, melakukan push, serta menguji hasil gabungan.

## Isi paket

```text
claude-virtual-office-workpack/
├── README.md
├── docs/
│   └── TECHNICAL_CONTRACT_V2.md
├── prompts/
│   ├── CHATGPT_FRONTEND.md
│   ├── CLAUDE_EXTENSION.md
│   └── GEMINI_BACKEND.md
└── templates/
    ├── REPORT_TEMPLATE.md
    ├── TEST_RESULTS_TEMPLATE.md
    └── INTEGRATION_CHECKLIST.md
```

Simpan dokumen PRD project yang sudah ada sebagai `docs/PRD.md`. Simpan `TECHNICAL_CONTRACT_V2.md` sebagai `docs/TECHNICAL_CONTRACT.md` setelah menggantikan versi kontrak lama.

## Workflow kerja

1. Pastikan GitHub repo memiliki `docs/PRD.md` dan `docs/TECHNICAL_CONTRACT.md`.
2. Berikan prompt yang sesuai kepada masing-masing AI beserta dokumen PRD dan kontrak.
3. Minta setiap AI membaca dokumen dan mengonfirmasi scope sebelum coding.
4. Setiap AI mengerjakan hanya area kepemilikannya.
5. Setiap AI menyerahkan paket source files + laporan + instruksi + hasil tes.
6. Project owner meninjau laporan, menyalin file ke repo, menjalankan langkah integrasi, lalu push.
7. Jika ada error, kirim error dan file terkait kembali ke AI pemilik modul.
8. Jangan menggabungkan perubahan yang mengubah kontrak API/schema sebelum disetujui.

## Pembagian kerja

| AI | Area | Deliverable |
|---|---|---|
| ChatGPT | `apps/web/` | Frontend, dashboard, visualisasi 3D |
| Claude | `apps/extension/` dan usulan `packages/contracts/` | Chrome Extension, deteksi status, pairing client, heartbeat client |
| Gemini | `supabase/` | SQL migrations, RLS, Edge Functions, status lifecycle, Realtime |

**Catatan penting tentang mode kerja:** AI yang tidak punya akses langsung ke repository/terminal tetap harus menghasilkan source files lengkap sebagai attachment atau arsip yang dapat diunduh. Jangan mengklaim sudah mengubah GitHub, menjalankan SQL, deploy, atau mengetes sesuatu jika tindakan itu tidak benar-benar dilakukan.

## Aturan penyerahan hasil

Setiap AI wajib menyerahkan:
- Seluruh source files dengan struktur folder yang benar.
- `REPORT.md`
- `INSTALLATION.md`
- `TEST_RESULTS.md`
- `CHANGELOG.md`

Untuk Gemini, sertakan seluruh SQL migration dan urutan eksekusinya. Jangan meminta project owner menulis ulang kode dari jawaban chat.

## Hal yang tidak boleh dilakukan

- Jangan mengerjakan area AI lain tanpa persetujuan.
- Jangan mengubah nama field/API/status secara sepihak.
- Jangan memasukkan Supabase Service Role key ke frontend atau extension.
- Jangan mengumpulkan prompt, jawaban Claude, riwayat percakapan, atau file upload.
- Jangan menganggap UI/DOM Claude Web sebagai API stabil.
- Jangan menghapus atau menimpa file existing tanpa menjelaskan alasannya dan membuat daftar perubahan.
