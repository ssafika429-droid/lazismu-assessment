# Dokumentasi Sistem Asesmen Karyawan Lazismu

Daftar isi seluruh dokumentasi proyek. Dokumentasi teknis tiap aplikasi juga tersedia di
[README backend](../lazismu-backend/README.md) dan [README frontend](../lazizmu-frontend/README.md).

## 0. Dokumen finalisasi / serah terima AI (2026-12-13) — BACA DAHULU

Mulai dari [`project/AI_HANDOVER.md`](project/AI_HANDOVER.md). Indeks lengkap: [`project/DOCUMENTATION_INDEX.md`](project/DOCUMENTATION_INDEX.md).
Dokumen berikut menggantikan status lama bila ada konflik: `PROJECT_STATUS.md`, `PROJECT_PRD.md`, `PROJECT_ARCHITECTURE.md`, `REPOSITORY_STRUCTURE.md`, `TESTING_AND_KNOWN_ISSUES.md`, `NEXT_STEPS.md` (semua di `project/`).

## 1. Dokumentasi umum proyek (`project/`)

| Dokumen | Isi |
|---|---|
| [`IMPLEMENTATION_PROGRESS_REPORT.md`](project/IMPLEMENTATION_PROGRESS_REPORT.md) | Implementation Progress Report — Lazismu Assessment |
| [`NEXT_IMPLEMENTATION_GAP_ANALYSIS.md`](project/NEXT_IMPLEMENTATION_GAP_ANALYSIS.md) | Next Implementation Gap Analysis — Lazismu Assessment |
| [`POST_IMPLEMENTATION_VERIFICATION.md`](project/POST_IMPLEMENTATION_VERIFICATION.md) | Post-Implementation Verification — Read Only |
| [`PROJECT_AUDIT_AND_IMPLEMENTATION_REPORT.md`](project/PROJECT_AUDIT_AND_IMPLEMENTATION_REPORT.md) | Laporan Audit dan Implementasi Project |

## 2. Database dan DDL (folder ini)

> **Penting:** `DAY3_COMPLETE_DDL_CANDIDATE_MYSQL84.sql` adalah DDL acuan proyek dan dirujuk oleh manifest
> `lazismu-backend/database/schema/lazismu-core-v1.json`. Dokumen Day 3 sengaja tetap di folder ini sampai keputusan
> schema disetujui. Memilih DDL **bukan** izin untuk menerapkannya ke database.

| Dokumen | Isi |
|---|---|
| [`DAY3_COMPLETE_DDL_CANDIDATE_MYSQL84.sql`](DAY3_COMPLETE_DDL_CANDIDATE_MYSQL84.sql) | Skrip DDL kandidat (SQL) |
| [`DAY3_CORE_DDL_CANDIDATE_MYSQL84.sql`](DAY3_CORE_DDL_CANDIDATE_MYSQL84.sql) | Skrip DDL kandidat (SQL) |
| [`DAY3_DDL_CANDIDATE_MYSQL84.sql`](DAY3_DDL_CANDIDATE_MYSQL84.sql) | Skrip DDL kandidat (SQL) |
| [`DAY3_DDL_MYSQL84_CANDIDATE.md`](DAY3_DDL_MYSQL84_CANDIDATE.md) | Day 3 — Candidate MySQL 8.4 Schema Specification |
| [`DAY3_DDL_RECONCILIATION_GUIDE.md`](DAY3_DDL_RECONCILIATION_GUIDE.md) | Day 3 — Offline MySQL DDL Reconciliation |
| [`DAY3_DDL_RECONCILIATION_REPORT.md`](DAY3_DDL_RECONCILIATION_REPORT.md) | Day 3 — Migration DDL Reconciliation Report |
| [`DAY3_MIGRATION_APPROVAL_CHECKLIST.md`](DAY3_MIGRATION_APPROVAL_CHECKLIST.md) | Day 3 — Migration Approval Checklist |
| [`DAY3_MIGRATION_IMPLEMENTATION_BLUEPRINT.md`](DAY3_MIGRATION_IMPLEMENTATION_BLUEPRINT.md) | Day 3 — Migration Implementation Blueprint |
| [`DAY3_MIGRATION_REMEDIATION_PLAN.md`](DAY3_MIGRATION_REMEDIATION_PLAN.md) | Day 3 — Migration Remediation Implementation Plan |
| [`DAY3_MIGRATION_SCHEMA_INVENTORY.md`](DAY3_MIGRATION_SCHEMA_INVENTORY.md) | Day 3 — Migration Schema Inventory |
| [`DAY3_NEXT_ACTION_REPORT.md`](DAY3_NEXT_ACTION_REPORT.md) | Day 3 — Schema Source Trace and Next Actions |
| [`DAY3_SCHEMA_MIGRATION_RECONCILIATION.md`](DAY3_SCHEMA_MIGRATION_RECONCILIATION.md) | Day 3 — Rekonsiliasi Schema MySQL dengan Migration dan Model |
| [`DAY3_SCHEMA_SOURCE_DECISION.md`](DAY3_SCHEMA_SOURCE_DECISION.md) | Day 3 — Keputusan Sumber Schema Core |
| [`DBA_HANDOFF_PACKAGE.md`](DBA_HANDOFF_PACKAGE.md) | Day 3 — DBA Handoff Package |
| [`DBA_MYSQL84_CORE_DDL_REQUEST.md`](DBA_MYSQL84_CORE_DDL_REQUEST.md) | Historical DBA Request — Lazismu Core DDL for MySQL 8.4 |
| [`STAGING_SCHEMA_DBA_HANDOFF.md`](STAGING_SCHEMA_DBA_HANDOFF.md) | Staging Schema DBA Handoff |

Terkait: [migration draft Core v1](../lazismu-backend/database/migration-drafts/core-v1/README.md) (belum disetujui), [`DATABASE_MIGRATION_REVIEW.md`](../lazismu-backend/DATABASE_MIGRATION_REVIEW.md), [`DDL_QUESTION_BANK_MYSQL84.sql`](../lazismu-backend/database/sql/DDL_QUESTION_BANK_MYSQL84.sql).

## 3. Dokumentasi API (`api/`)

| Dokumen | Isi |
|---|---|
| [`API_CONTRACT_FASE_2_4.md`](api/API_CONTRACT_FASE_2_4.md) | Kontrak API Fase 2–4 — Lazismu Assessment |

> Salinan identik sementara masih ada di `lazizmu-frontend/docs/API_CONTRACT_FASE_2_4.md`. Jadikan `api/` sebagai versi utama.

## 4. Keamanan dan pengujian (`security/`)

| Dokumen | Isi |
|---|---|
| [`BACKEND_PRIVACY_AUTHORIZATION_TEST_REPORT.md`](security/BACKEND_PRIVACY_AUTHORIZATION_TEST_REPORT.md) | Backend Privacy & Role Authorization Verification Report |
| [`EMPLOYEE_DATA_PRIVACY_AND_ROLE_AUTHORIZATION_AUDIT.md`](security/EMPLOYEE_DATA_PRIVACY_AND_ROLE_AUTHORIZATION_AUDIT.md) | Audit Privasi Data Karyawan dan Otorisasi Role |
| [`POST_IMPLEMENTATION_SECURITY_REGRESSION_AUDIT.md`](security/POST_IMPLEMENTATION_SECURITY_REGRESSION_AUDIT.md) | Post-Implementation Security Regression Audit — Lazismu |
| [`SECURITY-REVIEW.md`](security/SECURITY-REVIEW.md) | Security Review — Lazismu Assessment |
| [`TESTING_CREDENTIAL_ROTATION_PLAN.md`](security/TESTING_CREDENTIAL_ROTATION_PLAN.md) | Rencana Rotasi Kredensial Testing |

## 5. Deployment

Lihat [`../deploy/DEPLOYMENT.md`](../deploy/DEPLOYMENT.md) (panduan, contoh env/nginx, smoke test, backup). Belum pernah dijalankan di server.
