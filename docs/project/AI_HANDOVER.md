# AI_HANDOVER — baca ini dahulu

> **Jangan mengulang implementasi fitur yang sudah selesai. Baca AI_HANDOVER.md, PROJECT_STATUS.md, PROJECT_PRD.md, dan REPOSITORY_STRUCTURE.md terlebih dahulu. Periksa hanya bagian yang relevan dengan tugas baru. Jangan mengubah database utama, menjalankan migration, menghapus data, atau melakukan commit/push tanpa persetujuan pengguna.**

## 1. Proyek
Sistem Asesmen Karyawan Lazismu. Laravel 13 (PHP 8.3) + React 19/Vite + MySQL 8.4. Empat jenis asesmen (Rekrutmen, Karyawan Kontrak, Promosi Kadiv, Promosi Manager); alur SDA → Kadiv → Manager. Pengguna menulis dalam bahasa Indonesia, ingin jawaban praktis, bukti nyata, dan laporan jujur PASS/FAIL/NOT VERIFIED.

## 2. Lokasi dan folder valid
Repo: `D:\lazismu-assessment\lazismu-assessment-github` (branch `workspace-sync`, HEAD `aac08d8`, perubahan belum di-commit).
- Backend: `lazismu-backend` · Frontend: `lazizmu-frontend` (ejaan "lazizmu") · Docs: `docs` · Deploy: `deploy`.
- **Abaikan** `D:\lazismu-assessment\lazismu-backend|lazizmu-frontend|docs` (salinan lama) dan semua folder backup. Rincian: `REPOSITORY_STRUCTURE.md`.

## 3. File sumber utama
Backend: `routes/api.php`; `app/Services/Assessment/*` (AssessmentService, WorkflowService, AnswerService); `app/Services/QuestionBank/*`; `app/Http/Controllers/Api/*`; `database/migrations/*`.
Frontend: `src/App.jsx`; `src/components/Alert.jsx`, `ConfirmDialog.jsx`, `DeleteDraftAction.jsx`; `src/pages/sda/*` (`kelola/` wizard formulir, `PenilaianLanding.jsx` final); `src/services/*`; `package.json` (daftar test eksplisit).
Arsitektur lengkap: `PROJECT_ARCHITECTURE.md`.

## 4. Aturan bisnis (ditetapkan)
Lihat `PROJECT_PRD.md` bagian 4–9. Inti: satu formulir PUBLISHED per objek; formulir aktif hanya untuk asesmen baru; snapshot menjaga isi lama; hapus hanya DRAFT; hapus pertanyaan hanya jika tak terpakai (409 jika terpakai); Detail baca-saja dan hanya isi snapshot; tanpa asesmen ganda.

## 0. Pembaruan 2026-12-15 (baca dahulu)
- Penyempurnaan Alert selesai: tautan validasi + penanda `aria-invalid`, 422 terstruktur (`getApiErrorItems`), banner/Note memakai `Alert`. 13 file frontend sudah ada di laptop (hash cocok). Tes: vitest 237, node 78, ESLint bersih.
- **Keputusan baru:** import jawaban asesmen via Excel (banyak peserta, template dari formulir aktif) **dipertahankan sebagai fitur opsional, implementasi DITUNDA** sampai pemilik menyetujui rencana. Kondisi saat ini hanya kerangka UI tanpa backend. Detail: `EXCEL_IMPORT_DECISION_AND_AUDIT.md`. Jangan hapus tombol Excel; jangan implementasi tanpa persetujuan.
- Status deployment sebenarnya: `DEPLOYMENT_READINESS.md` (belum siap produksi; belum diuji di laptop/MySQL 8.4.3).
- File baru: `EXCEL_IMPORT_DECISION_AND_AUDIT.md`, `DEPLOYMENT_READINESS.md`.

## 5. Sudah selesai (jangan diulang)
Question bank + hapus bersyarat; versi formulir + aktivasi ulang ("Gunakan versi ini"); hapus DRAFT dari daftar; Detail snapshot-only; anti-duplikat Edit/Simpan/Submit; optimasi Lanjutkan Draft (15→7 request); halaman PenilaianLanding (UX final); komponen Alert global + konversi ±47 berkas; Edit/resubmit/revisi; bug batch A–E (kecuali verifikasi Bug E di DB QA pengguna).

## 6. Hasil verifikasi
Lihat `PROJECT_STATUS.md` dan `TESTING_AND_KNOWN_ISSUES.md`. Ringkas: backend 532/532, frontend 222 + 76 PASS, UI e2e PASS — **semua di container**. Laptop MySQL 8.4.3 dan produksi NOT VERIFIED.

## 7. Belum selesai
Import Excel (ditunda, perlu persetujuan); deployment; verifikasi di laptop/MySQL 8.4; Bug E di DB QA;  keputusan jalur DB (A: pindahkan DB berjalan, B: DB kosong dari DDL inti). Rincian `NEXT_STEPS.md`.

## 8. Dilarang tanpa persetujuan pengguna
- Menyentuh `lazismu_assessment`, `lazismu_ui_testing_20261209`, `lz_verify_20261211_131353`.
- Menjalankan migration/rollback/SQL DDL atau SQL pengubah data di DB milik pengguna.
- Membaca/menampilkan `.env`, kredensial, `.codex\config.toml`, `.mcp.json`; membuka `prepare-qa-accounts.php`, `restore_assessment_types.php`, dan dua SQL di folder induk `D:\lazismu-assessment\`.
- Menghapus data uji, draft, jawaban, snapshot, akun, file; `git reset/clean/checkout` massal; commit/push.
- Mengubah alur SDA→Kadiv→Manager, aturan skor, role/permission; mengubah kode yang sudah PASS demi kerapian.
- Membuat build produksi atau menghindari guard `vite.config.js`.
- Mengklaim PASS tanpa pengujian; memakai timeout sebagai waktu loading.

## 9. Praktik kerja yang sudah terbukti
- Laptop bridge `device_bash` = VM Linux **tanpa PHP/MySQL**; DB nyata laptop tidak terjangkau. Uji backend/browser dilakukan di container dengan MySQL sekali pakai (`lz_uat`, `lz_perf`, tidak menyentuh DB pengguna).
- Menulis ke laptop: cadangkan dulu, bandingkan, `device_stage_files` lalu `device_commit_files` dengan `expectedMtimeMs`; jaga line ending (CRLF).
- File test frontend baru harus ditambahkan ke skrip `test` di `package.json`. Vitest: stub `VITE_API_BASE_URL` via `vi.hoisted`; ESLint `set-state-in-effect` = error.
- Hentikan hanya proses yang Anda mulai.

## 10. Langkah pertama AI baru
1. Baca dokumen bagian atas (4 dokumen).
2. Tanyakan/klarifikasi tugas; periksa hanya file terkait (`grep`, bukan audit penuh).
3. `git status` (read-only) untuk melihat kondisi kerja.
4. Jalankan hanya test yang relevan (`npm test` frontend; `php artisan test --filter=...` hanya bila PHP tersedia dan DB uji, bukan DB utama).
5. Laporkan dengan format PASS/FAIL/NOT VERIFIED beserta bukti.

## 11. Dokumen lain
`DOCUMENTATION_INDEX.md`, `NEXT_STEPS.md`, `deploy/DEPLOYMENT.md`, `docs/api/API_CONTRACT_FASE_2_4.md`, `docs/security/*`, `docs/README.md`.
