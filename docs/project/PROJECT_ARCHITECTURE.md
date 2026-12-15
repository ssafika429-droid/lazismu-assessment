# PROJECT_ARCHITECTURE

## Ringkasan
SPA React 19 + Vite (`lazizmu-frontend`) memanggil REST API Laravel 13 / PHP 8.3 (`lazismu-backend`) lewat axios dengan cookie sesi Sanctum dan header XSRF. Database MySQL 8.4 (target). Lokal: frontend `http://127.0.0.1:5173`, backend `http://127.0.0.1:8000`.

## Backend (`lazismu-backend`)
- Routing: `routes/api.php`. Publik: `POST /login` (throttle 5/menit), `/forgot-password`, `/reset-password`. Sisanya `auth:sanctum` + `password.changed`, plus `active` dan `role:` per grup.
- Middleware kustom: `EnsureUserHasRole`, `EnsureUserIsActive`, `EnsurePasswordIsChanged`.
- Controller (`app/Http/Controllers/Api`): Auth, Account, Employee, Indicator, Assessment, AssessmentScore/Attendance/Interview/Test/Promotion/Conclusion/File/Workflow, QuestionBankQuestion/Configuration/ConfigurationItem, Notification, Report, ManagerDashboard, dll. Logika bisnis ada di Service, bukan di controller.
- Service (`app/Services`): `Assessment/` (AssessmentService, WorkflowService, ScoringService, AnswerService, AttendanceService, PromotionService, FileService), `QuestionBank/` (QuestionService, ConfigurationService, IndicatorService, PublicationValidator), `Account/AccountService`, `Testing/ManualTestAccountProvisioner`.
- Support: `AssessmentParticipantScope` (cakupan data per role), `DeadlockRetry`.
- Model penting: Assessment, AssessmentType, AssessmentQuestionSnapshot, AssessmentAnswer, AssessmentScore, AssessmentHistory, AssessmentReview, PromotionDetail, Question, QuestionVersion, QuestionBankConfiguration(+Item), Employee, User, Role, Division, Indicator, Notification, AuditLog.

### Endpoint kunci
- Asesmen: `GET/POST /assessments`, `GET /assessments/{id}`, `DELETE /assessments/{id}` (hanya DRAFT, SDA), `GET /{id}/questionnaire`, `PATCH /{id}/question-answers`, `scores`, `attendance`, `interview`, `test`, `promotion`, `conclusion`, `files`.
- Alur: `POST /{id}/submit | kadiv-review | manager-review | request-revision | reject | approve | complete`.
- Bank pertanyaan: `/question-bank/questions` (CRUD, `archive`, `restore`, `versions`, `DELETE` permanen bersyarat); `/question-bank/configurations` (`published`, `publish`, `activate`, items + reorder).

### Snapshot
`AssessmentService::create` (dalam lock per jenis) menyalin item formulir `PUBLISHED` ke `assessment_question_snapshots`; `AssessmentAnswerService` menyimpan jawaban ke snapshot. Detail/Questionnaire membaca snapshot. Pembuatan ulang untuk karyawan+jenis yang sama mengembalikan draft yang ada (anti-duplikat).

### Versi formulir
`QuestionBankConfiguration` status `DRAFT` → `PUBLISHED` → `SUPERSEDED`. `publish` menerbitkan dan men-supersede versi aktif lama; `activate` mengembalikan versi `SUPERSEDED` menjadi `PUBLISHED`. Unik per `assessment_type_id`.

### Penghapusan
`AssessmentService::deletionBlockReason` + `deleteDraft` (transaksi; hapus snapshot, riwayat, berkas; catat audit). `QuestionBankQuestionService` menolak hapus bila dipakai.

### Autentikasi
Sanctum cookie-session; CSRF cookie; login throttle; akun dapat ditautkan ke karyawan; wajib ganti password pada login pertama/reset. Kredensial tidak didokumentasikan di sini.

## Database (berdasarkan bukti)
- Migration aktif di `database/migrations/` (16 berkas). Migrasi `baseline` **tidak membuat** 19 tabel inti (users, roles, employees, assessments, …); hanya memeriksa keberadaannya. Tabel inti berasal dari DDL (`docs/DAY3_CORE_DDL_CANDIDATE_MYSQL84.sql`) atau database yang sudah berjalan. Lihat `deploy/DEPLOYMENT.md` bagian 0.
- Migrasi proyek ini: tabel question bank (questions, question_versions, configurations, items, snapshots, answers), koreksi CHECK constraint, `sda_conclusion`, jenis `PROMOSI_MANAGER`, tautan akun-karyawan.
- `database/migration-drafts/core-v1/` = draf belum disetujui, **bukan** migration aktif.
- Skema referensi: `database/schema/lazismu-core-v1.json`, `database/sql/DDL_QUESTION_BANK_MYSQL84.sql`.

## Frontend (`lazizmu-frontend/src`)
- Routing: `App.jsx` (react-router 7) dengan `ProtectedRoute allowedRoles`. Area SDA (`/dashboard`, `/rekrutmen`, `/karyawan-kontrak`, `/promosi-kadiv`, `/promosi-manager`, `/penilaian`, `/kelola-asesmen/:objek`, `/formulir-asesmen`, `/question-bank`, `/susun-soal`, `/indikator`, `/kelola-akun`, laporan, riwayat), `/kadiv/*`, `/manager/*`.
- `pages/` (per role, `sda/kelola/` untuk wizard formulir), `components/` (Alert, ConfirmDialog, DeleteDraftAction, AssessmentFilesPanel, AssessmentQuestionnairePanel, …), `services/` (api.js axios, apiErrors, kontrak asesmen, validasi), `hooks/` (usePublishedQuestionBank, …), `styles/` (alert.css, dll).
- Komponen `Alert` (variant error/warning/success/info) adalah standar pesan; `ConfirmDialog` menggantikan `window.confirm`.
- Test: vitest + node:test; daftar berkas test eksplisit di `package.json`.
