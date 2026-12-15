# REPOSITORY_STRUCTURE

Audit read-only, 2026-12-13 (laptop `laptop-p5bfoqns`). Tidak ada file yang dihapus/dipindah.

## Jawaban singkat
**Buka dahulu:** `D:\lazismu-assessment\lazismu-assessment-github` (branch `workspace-sync`, HEAD `aac08d8`, **226 perubahan belum di-commit**: 91 modified, 10 deleted, 125 untracked).
Sumber kebenaran: backend = `lazismu-assessment-github\lazismu-backend`; frontend = `lazismu-assessment-github\lazizmu-frontend`; dokumentasi = `lazismu-assessment-github\docs`; deployment = `lazismu-assessment-github\deploy`.
**Jangan jadikan sumber:** folder saudara `D:\lazismu-assessment\lazismu-backend`, `\lazizmu-frontend`, `\docs` (salinan LAMA).

## Inventaris
| # | Path | Fungsi | Status | Sumber utama? | Risiko bila diubah/dihapus |
|---|---|---|---|---|---|
| 1 | `D:\lazismu-assessment\lazismu-assessment-github\lazismu-backend` | Backend Laravel 13 aktif | ACTIVE | **Ya** | Tinggi |
| 2 | `...\lazismu-assessment-github\lazizmu-frontend` | Frontend React/Vite aktif | ACTIVE | **Ya** | Tinggi |
| 3 | `...\lazismu-assessment-github\docs` (`api/`, `project/`, `security/`, DAY3_*, `README.md`) | Dokumentasi resmi | ACTIVE | **Ya** | Sedang |
| 4 | `...\lazismu-backend\tests` (Feature, Unit, Support) dan `...\lazizmu-frontend\src\**\*.test.*` | Test | ACTIVE | Ya | Tinggi |
| 5 | `...\lazismu-backend\database\migrations` (16 berkas) | Migration aktif | ACTIVE | **Ya** | Sangat tinggi: jangan diubah/dijalankan tanpa persetujuan |
| 6 | `...\lazismu-backend\database\migration-drafts\core-v1` | Draf migration tabel inti, belum disetujui | DRAFT | Bukan | Sedang; salah dijalankan = konflik skema |
| 7 | `...\lazismu-backend\database\schema\lazismu-core-v1.json`, `database\sql\DDL_QUESTION_BANK_MYSQL84.sql`, `docs\DAY3_*DDL*.sql` | Referensi skema/DDL | NEEDS REVIEW | Referensi, bukan eksekusi | Sedang; ada 3 SQL DAY3 mirip (lihat duplikasi) |
| 8 | `...\lazismu-assessment-github\deploy` | Panduan deploy, contoh env/nginx, backup, smoke test, `db-inspect` | ACTIVE | Ya | Sedang |
| 9 | `deploy\db-inspect\hasil\` | Hasil inspeksi DB (gitignored) | BACKUP | Bukan | Rendah (bisa dibuat ulang) |
| 10 | `deploy\verify-primary-backup.ps1.bak*` (4 berkas) | Cadangan skrip | BACKUP | Bukan | Rendah |
| 11 | `D:\lazismu-assessment\database-backups\` (`sync-20261211`, `sync-20261212`, `sync-20261212-alert`, `sync-backup-20261212`, 2 dump `.sql`) | Cadangan hasil sinkronisasi + dump DB | BACKUP | **Bukan** | Dump = data sensitif; jangan dihapus |
| 12 | `D:\lazismu-backups\2026-12-09-pra-penataan` | Backup penuh sebelum penataan (repo + `.git` bundle + file unik folder lama, manifest SHA-256) | BACKUP | **Bukan** | Memuat salinan `.env`, dump DB, dan file folder lama; sensitif; jangan dihapus |
| 13 | `D:\lazismu-assessment\lazismu-backend` | Salinan backend LAMA (2 Des) | DUPLICATE / ARCHIVE | **Bukan** | Mengandung `.env` dan SQL; jangan dihapus. Berbeda dari repo: app 43, tests 25, migrations 4, routes 1 berkas |
| 14 | `D:\lazismu-assessment\lazizmu-frontend` | Salinan frontend LAMA (src terbaru 3 Des) | DUPLICATE / ARCHIVE | **Bukan** | 101 berkas `src` berbeda; ada `.env` |
| 15 | `D:\lazismu-assessment\docs` | Salinan dokumen lama (rata, tanpa subfolder) + `mockup-kelola-asesmen` | DUPLICATE | Bukan | Rendah; `mockup-kelola-asesmen` unik, pertahankan |
| 16 | `...\lazizmu-frontend\docs\API_CONTRACT_FASE_2_4.md`, `...\lazismu-backend\API_CONTRACT_FASE_2_4.md` (dihapus di working tree) | Salinan kontrak API | DUPLICATE | Versi utama: `docs\api\` | Rendah |
| 17 | `...\lazizmu-frontend\dist` | Hasil build lama | ARCHIVE | Bukan | Rendah; bisa dibuat ulang; jangan diandalkan |
| 18 | `...\lazismu-backend\.claude`, `.codex`, `AGENTS.md`, `CLAUDE.md`, `boost.json`, `skills-lock.json` | Konfigurasi alat AI/Laravel Boost | ACTIVE (tooling) | Bukan kode aplikasi | `.codex\config.toml` dan `.mcp.json` sensitif |
| 19 | `...\lazismu-backend\prepare-qa-accounts.php`, `restore_assessment_types.php` | Skrip lokal (gitignored); isi **tidak dibuka** dalam audit | NEEDS REVIEW | Bukan | Dapat mengubah DB; jangan dijalankan |
| 20 | `lazismu_assessment_original_backup.sql`, `lazismu_assessment_revised.sql` (di backend lama & repo) | Dump DB | BACKUP | Bukan | Data sensitif; gitignored |
| 21 | `D:\lazismu-assessment\.agents`, `.vscode` | Konfigurasi alat | ARCHIVE | Bukan | Rendah |
| 22 | `...\lazismu-backend\vendor`, `...\lazizmu-frontend\node_modules` | Dependensi | ACTIVE (generated) | Bukan | Bisa dibuat ulang |

## Duplikasi yang ditemukan
1. **Backend/Frontend ganda** (baris 13–14): versi di `D:\lazismu-assessment\` lebih tua; semua pekerjaan Alert, Kelola Asesmen, Lanjutkan Draft ada hanya di folder repo.
2. **Dokumen** (baris 15–16): `docs\README.md` repo menyatakan `docs\api\` sebagai versi utama kontrak API.
3. **Tiga DDL kandidat** `DAY3_{COMPLETE,CORE,}_DDL_CANDIDATE_MYSQL84.sql`: berbeda isi (32 tabel vs 19 tabel inti). Acuan resmi per `docs\README.md`: `DAY3_COMPLETE_...`; yang diuji berjalan bersama `migrate`: `DAY3_CORE_...` (lihat `deploy\DEPLOYMENT.md`).
4. Migration: `migrations/` (aktif) vs `migration-drafts/core-v1/` (draf) — bukan duplikat fungsi, jangan dicampur.

## Dokumen yang tidak sesuai kondisi terbaru
- `docs\README.md` bagian 5 berkata deployment "Belum tersedia"; padahal `deploy\DEPLOYMENT.md` sudah ada.
- `docs\PROGRES-KELOLA-ASESMEN.md` (10 Des): angka test (107 FE / 432 BE) dan status sudah usang; yang berlaku: `PROJECT_STATUS.md` dan `TESTING_AND_KNOWN_ISSUES.md`.
- `docs\project\*` dan `docs\security\*`: laporan historis; baca sebagai konteks, bukan status terkini.

## Jangan diubah sembarangan
`database\migrations\*`, `database\schema\*`, `.env*`, `.codex`, `.mcp.json`, `routes\api.php`, `app\Services\Assessment\*`, `app\Services\QuestionBank\*`, `src\components\Alert.jsx`, `src\pages\sda\PenilaianLanding.jsx` (UX final), `vite.config.js` (guard produksi).

## Folder yang dibuka AI berikutnya
1. `lazismu-assessment-github\docs\project\AI_HANDOVER.md`
2. lalu hanya bagian kode yang relevan di `lazismu-backend` / `lazizmu-frontend` dalam repo yang sama.
