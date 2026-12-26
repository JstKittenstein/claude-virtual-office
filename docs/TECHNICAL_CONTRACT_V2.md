# Claude Virtual Office — Technical Contract V2

**Version:** 2.0  
**Status:** Shared implementation contract  
**Purpose:** Menjadi sumber kebenaran teknis untuk tiga AI developer dan project owner.

> Dokumen ini harus digunakan bersama `docs/PRD.md`. Jika ada konflik, jangan menebak: laporkan konflik dan minta keputusan project owner.

---

## 1. Product scope

Claude Virtual Office adalah dashboard web untuk memantau hingga delapan akun Claude Web yang berjalan pada delapan Google Chrome Profiles terpisah di satu PC Windows.

Dashboard menampilkan kantor virtual 3D dengan delapan meja dan karakter karyawan. Dashboard dapat dibuka melalui HP maupun desktop.

### Termasuk V1
- Claude Web saja.
- Satu Chrome Extension per Chrome Profile.
- Satu employee terhubung ke satu extension device.
- Manual pairing menggunakan kode sekali pakai.
- Status `working`, `idle`, `offline`.
- Heartbeat, offline detection, dan activity history.
- Dashboard web dengan Supabase Realtime.
- Kantor virtual 3D yang ringan dan responsif.

### Tidak termasuk V1
- Claude Desktop atau Claude Code monitoring.
- Membaca/mengirim prompt dan response Claude.
- Mengontrol sesi Claude atau mengirim prompt otomatis.
- Memantau aktivitas Windows atau website lain.
- Multi-tenant SaaS kompleks.

## 2. Stack

- Web: Next.js, React, TypeScript, Tailwind CSS.
- 3D: Three.js, React Three Fiber, Drei.
- Extension: Chrome Extension Manifest V3, TypeScript, Chrome APIs.
- Backend: Supabase PostgreSQL, Edge Functions, Realtime.
- Hosting web: Vercel.
- Repository: GitHub.
- Package manager: ikuti konfigurasi repo yang sudah ada. Jika belum ada, usulkan pnpm; jangan mengganti package manager tanpa persetujuan.

## 3. Ownership

| Developer | Folder utama | Tanggung jawab |
|---|---|---|
| ChatGPT | `apps/web/` | Dashboard, UI, 3D office, realtime client |
| Claude | `apps/extension/` | Extension, browser detection, pairing/heartbeat client |
| Gemini | `supabase/` | Database, SQL migrations, RLS, Edge Functions, status lifecycle |

`packages/contracts/` adalah shared interface. Claude menyiapkan usulan awal TypeScript contracts; ChatGPT dan Gemini wajib review. Perubahan breaking harus disetujui project owner dan seluruh AI yang terdampak.

Setiap AI boleh membuat fixtures/mock di dalam folder miliknya, tetapi mock harus jelas terpisah dari production integration dan mengikuti contract.

## 4. Git and handoff model

Project owner menyimpan repository utama di GitHub dan melakukan integrasi manual dari paket file yang diserahkan AI.

Branch yang disarankan:
- `main`
- `feat/frontend-3d`
- `feat/extension-monitoring`
- `feat/supabase-backend`

Jika AI benar-benar memiliki akses Git, AI boleh bekerja di branch miliknya. Jika tidak, AI harus menyerahkan arsip/attachment source lengkap dengan struktur path. AI tidak boleh mengklaim telah push atau mengubah repo tanpa bukti tindakan nyata.

Project owner bertanggung jawab untuk:
- Menaruh file pada path yang benar.
- Meninjau perubahan dan mencegah overwrite yang tidak disengaja.
- Menjalankan SQL migrations sesuai urutan.
- Mengisi environment variables/secrets.
- Melakukan commit dan push.
- Menjalankan integrasi dan menyampaikan error kepada pemilik modul.

Setiap paket hasil wajib berisi `REPORT.md`, `INSTALLATION.md`, `TEST_RESULTS.md`, dan `CHANGELOG.md`.

## 5. Repository target

```text
claude-virtual-office/
├── apps/
│   ├── web/                    # ChatGPT
│   └── extension/              # Claude
├── packages/
│   └── contracts/              # shared types/schemas
├── supabase/                   # Gemini
│   ├── migrations/
│   └── functions/
│       ├── heartbeat/
│       ├── create-pairing-code/
│       ├── pair-device/
│       └── revoke-device/
├── docs/
│   ├── PRD.md
│   └── TECHNICAL_CONTRACT.md
└── package.json
```

AI harus memeriksa repo aktual sebelum mengasumsikan struktur ini sudah ada. Jangan menghapus struktur yang sudah berjalan.

## 6. Shared status model

```typescript
export type EmployeeStatus = "working" | "idle" | "offline";
```

Definisi:
- `working`: minimal satu tab Claude Web eligible di profile terkait sedang menghasilkan respons berdasarkan sinyal UI yang tervalidasi.
- `idle`: minimal satu tab Claude Web eligible tersedia dan tidak sedang menghasilkan respons.
- `offline`: tidak ada tab Claude Web eligible, atau heartbeat device sudah melewati batas stale yang ditetapkan server.

Status koneksi extension/dashboard adalah indikator terpisah, bukan enum employee status tambahan.

## 7. Shared TypeScript data contracts

Semua timestamp memakai ISO 8601 UTC.

```typescript
export type EmployeeStatus = "working" | "idle" | "offline";

export interface Employee {
  id: string;
  name: string;
  avatar: string | null;
  desk_number: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface EmployeeStatusRecord {
  employee_id: string;
  status: EmployeeStatus;
  last_seen: string | null;
  status_since: string | null;
  current_session_started_at: string | null;
  updated_at: string;
}

export interface ActivityLog {
  id: string;
  employee_id: string;
  status: EmployeeStatus;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number | null;
  created_at: string;
}

export interface ExtensionDevice {
  id: string;
  employee_id: string;
  device_name: string | null;
  is_active: boolean;
  last_seen: string | null;
  created_at: string;
}

export interface HeartbeatRequest {
  device_id: string;
  status: "working" | "idle";
  detected_at: string;
}

export interface HeartbeatResponse {
  success: boolean;
  server_time: string;
  next_heartbeat_ms: number;
}
```

Ini baseline, bukan izin untuk mengabaikan edge cases. Detail pairing dan presence harus ditambahkan sebagai contract yang eksplisit sebelum integrasi.

## 8. Monitoring constraints

Claude Web tidak menyediakan public activity-status API yang dijamin stabil untuk kebutuhan ini. Extension perlu mengamati sinyal UI/DOM, misalnya indikator generating atau tombol stop, dan mengujinya terhadap UI live.

Ketentuan:
- Jangan menyatakan deteksi akurat sebelum pengujian nyata.
- Jangan mengambil atau mengirim isi prompt, response, riwayat percakapan, atau file upload.
- Jangan menebak `working` ketika sinyal ambigu.
- Jika selector berubah/tidak ditemukan, laporkan kondisi tidak diketahui secara aman dan jangan mengirim status palsu.
- Background tabs harus ikut dihitung.
- Jika ada beberapa tab: salah satu generating = `working`; ada tab tetapi tidak generating = `idle`.

## 9. Heartbeat and offline lifecycle

Nilai awal:
```typescript
export const HEARTBEAT_INTERVAL_MS = 15_000;
export const OFFLINE_TIMEOUT_MS = 60_000;
```

Heartbeat normal hanya mengirim `working` atau `idle`. Server memvalidasi device credential dan menentukan employee dari device record, bukan dari `employee_id` yang dipercaya dari client.

**No eligible Claude tab:** jangan mengirim `offline` sebagai heartbeat biasa. Extension harus mengirim presence event/payload eksplisit ketika tab terakhir ditutup jika memungkinkan. Jika browser/profile ditutup sebelum sempat mengirim, server menentukan Offline setelah heartbeat timeout.

Gemini harus mendefinisikan mekanisme server-side untuk:
1. Menerima presence/no-tab event.
2. Menandai device stale setelah timeout.
3. Menutup activity interval sebelumnya.
4. Mengubah employee status ke Offline.
5. Memicu perubahan yang dapat dikonsumsi Realtime.

Mekanisme timeout tidak boleh hanya bergantung pada tampilan frontend. Pilih dan dokumentasikan implementasi server-side yang sesuai dengan Supabase yang tersedia, misalnya scheduled job/cron atau mekanisme server-side lain. Jangan mengklaim cron aktif sebelum benar-benar dikonfigurasi dan diuji.

## 10. Pairing contract

Flow:
1. Dashboard meminta pairing code untuk employee tertentu.
2. Backend membuat kode acak, single-use, dengan masa berlaku singkat.
3. User memasukkan kode di extension popup.
4. Extension menukar kode melalui pairing endpoint.
5. Backend mengonsumsi kode dan membuat device association.
6. Backend menerbitkan device credential.
7. Extension menyimpan credential secara lokal.

Ketentuan:
- Pairing code single-use dan memiliki expiry.
- Device token dapat direvoke.
- Simpan hash token di server jika memungkinkan.
- Jangan percaya `employee_id` dari heartbeat client.
- Satu employee hanya punya satu device aktif pada V1, kecuali project owner menyetujui perubahan.
- Jangan memakai nama Chrome Profile sebagai identitas.

Gemini harus menyerahkan schema request/response pairing di shared contract sebelum integrasi. Claude membuat extension client; ChatGPT membuat dashboard UI.

## 11. Database baseline

Tabel inti:

### `employees`
`id`, `name`, `avatar`, `desk_number`, `is_active`, `created_at`, `updated_at`

### `extension_devices`
`id`, `employee_id`, `device_name`, `token_hash`, `is_active`, `last_seen`, `created_at`

### `employee_status`
`employee_id`, `status`, `last_seen`, `status_since`, `current_session_started_at`, `updated_at`

### `activity_logs`
`id`, `employee_id`, `status`, `started_at`, `ended_at`, `duration_seconds`, `created_at`

### `pairing_codes`
`id`, `employee_id`, `code_hash`, `expires_at`, `used_at`, `created_at`

Gemini boleh menambah tabel/kolom yang diperlukan untuk presence dan scheduled offline processing. Semua perubahan harus dijelaskan dan tercermin pada API/shared contracts.

Requirements:
- UUID primary keys.
- Foreign keys, constraints, indexes.
- Desk number unik dan valid untuk layout V1.
- RLS aktif.
- Tidak ada unrestricted public access.
- Service Role hanya di trusted server-side environment.

## 12. API baseline

### Heartbeat
```text
POST /functions/v1/heartbeat
Authorization: Bearer DEVICE_TOKEN
```

Request:
```json
{
  "device_id": "device-uuid",
  "status": "working",
  "detected_at": "2026-12-27T10:00:00.000Z"
}
```

Response:
```json
{
  "success": true,
  "server_time": "2026-12-27T10:00:01.000Z",
  "next_heartbeat_ms": 15000
}
```

Backend wajib:
- Memvalidasi token dan device aktif.
- Memetakan device ke employee.
- Memvalidasi status dan timestamp.
- Memperbarui last_seen.
- Memproses transisi status secara aman/idempotent.
- Membuat log hanya saat transisi, bukan setiap heartbeat.

Pairing/presence endpoints wajib didefinisikan secara eksplisit oleh Gemini dan disetujui sebelum kedua client mengimplementasikan integrasi.

## 13. Activity logs

Activity log adalah interval status, bukan rekaman setiap heartbeat.

Saat status berubah:
1. Tutup interval terbuka sebelumnya.
2. Hitung durasi jika tersedia.
3. Buat interval baru.
4. Perbarui current status record.

Transisi harus atomic atau memiliki perlindungan setara terhadap duplicate interval, termasuk transisi Offline akibat timeout.

## 14. Realtime

Frontend melakukan initial fetch lalu subscribe ke perubahan `employee_status`.

Alur:
1. Backend menyimpan status.
2. Realtime memancarkan perubahan.
3. Frontend memperbarui state employee.
4. Karakter berubah animasi/visibilitas.
5. Ringkasan jumlah status diperbarui.

Ketika Realtime terputus:
- Tampilkan status koneksi terpisah dari status employee.
- Reconnect.
- Refresh data setelah koneksi pulih.

Jangan memakai polling satu detik sebagai mekanisme utama. Frontend menggunakan Supabase anon/publishable key dan RLS. Jangan pernah memasukkan Service Role key ke bundle browser.

## 15. Frontend/3D requirements

ChatGPT mengimplementasikan:
- Office satu ruangan, stylized low-poly.
- Delapan meja: empat kiri, empat kanan, aisle di tengah.
- Karakter chibi reusable.
- Working: duduk mengetik.
- Idle: duduk istirahat.
- Offline: karakter disembunyikan.
- Isometric camera, zoom, pan, reset.
- Dashboard responsive untuk HP dan desktop.
- Loading, empty, error, disconnected states.
- Data mock harus terpisah dari production service.

Optimalkan mobile. Hindari geometry berlebihan, shadows/postprocessing berat, dan particle yang tidak perlu.

## 16. Security and privacy

Data yang boleh dikumpulkan:
- Device ID.
- Employee association.
- Status.
- Timestamp/heartbeat.
- Metadata pairing/device yang diperlukan.

Dilarang mengumpulkan:
- Prompt.
- Response.
- Conversation history.
- Uploaded files.
- Aktivitas browsing lain.
- Data Windows yang tidak relevan.

Token di Chrome storage bukan secret yang tidak bisa diekstrak. Perlakukan sebagai credential yang dapat direvoke; jangan menjanjikan perlindungan absolut dari pengguna lokal yang menguasai mesin.

## 17. Integration and acceptance tests

### Single employee
1. Buat employee.
2. Generate pairing code.
3. Pair extension.
4. Buka Claude Web.
5. Pastikan status Idle.
6. Mulai generate.
7. Pastikan status Working.
8. Selesaikan generate.
9. Pastikan kembali Idle.
10. Tutup tab Claude terakhir dan uji presence/no-tab behavior.
11. Tutup browser/profile dan uji timeout Offline.
12. Buka lagi dan pastikan reconnect.

### Multiple profiles
- Pair beberapa Chrome Profiles.
- Pastikan status tiap profile terisolasi.
- Heartbeat device A tidak boleh mengubah employee B.
- Pastikan dashboard menerima update yang sesuai.

### Security/reliability
- Pairing code expired ditolak.
- Pairing code reused ditolak.
- Revoked token ditolak.
- Invalid status ditolak.
- Stale heartbeat menjadi Offline.
- Retry tidak membuat duplicate activity interval.
- Heartbeat tidak membuat log baru setiap 15 detik.
- RLS mencegah akses yang tidak berhak.

## 18. Definition of done

Sebuah deliverable dianggap siap integrasi jika:
- Semua source files diserahkan dengan path yang benar.
- Build/test yang diklaim benar-benar dijalankan dan hasilnya dicatat.
- Setup dan langkah integrasi jelas.
- Tidak menimpa file existing tanpa penjelasan.
- Known limitations disebutkan.
- Laporan perubahan dan daftar file lengkap tersedia.

Project belum dianggap selesai hanya karena UI terlihat bagus atau extension berhasil build. Workflow harus lolos end-to-end test.

## 19. Change control

Jika menemukan contract yang tidak lengkap:
1. Jelaskan masalah dan dampaknya.
2. Usulkan perubahan terkecil.
3. Sebutkan module yang terdampak.
4. Tunggu persetujuan project owner untuk breaking changes.
5. Update dokumen dan shared contracts secara konsisten.
