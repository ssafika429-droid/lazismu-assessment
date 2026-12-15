# Day 3 — DBA Handoff Package

> **Update 2026-12-06:** the project has selected
> `DAY3_COMPLETE_DDL_CANDIDATE_MYSQL84.sql` as its full-schema reference
> (32 tables: 19 Core, 7 Laravel Support, 6 Question Bank), SHA256
> `E9BD9ADCEDC8DB718BA5ADF8AB6D942F84436B044B4B3B41D7DBE3E3E0000C7D`.
> `DAY3_CORE_DDL_CANDIDATE_MYSQL84.sql` remains the Core-only reference
> (19 tables), SHA256
> `AA83CB9A7BF286764AFE91D9EEF16A8AAEC3BFA616459BA8FA586A242BE7C2B3`.
> This historical handoff must not be used to request a new file selection.
> External DBA review, if separately requested, concerns the selected source
> and does not authorize execution. Migration history remains unknown.

## Historical purpose (before project DDL selection)

Request the authoritative, approved, schema-only DDL for the 19 externally
managed Lazismu core tables. The response will be reconciled with the Laravel
baseline and the six repository-owned Question Bank migrations before any
database operation is considered.

This package records an earlier request for DBA review of Core DDL. It is not
the selected DDL, and it does not authorize connecting to or changing a
database. No database metadata was queried while preparing it.

## Files to send

Send these artifacts together so the DBA can compare the requested core schema
with the application-owned requirements:

1. [`DBA_HANDOFF_PACKAGE.md`](./DBA_HANDOFF_PACKAGE.md) — request summary,
   expected response, checklist, questions, and email draft.
2. [`DBA_MYSQL84_CORE_DDL_REQUEST.md`](./DBA_MYSQL84_CORE_DDL_REQUEST.md) —
   detailed core-table scope, metadata requirements, and read-only capture
   examples.
3. [`DAY3_DDL_MYSQL84_CANDIDATE.md`](./DAY3_DDL_MYSQL84_CANDIDATE.md) —
   source-derived Question Bank and support-table candidate; not an approved
   core schema.
4. [`STAGING_SCHEMA_DBA_HANDOFF.md`](./STAGING_SCHEMA_DBA_HANDOFF.md) —
   staging ownership, isolation, and safety requirements.
5. [`DDL_QUESTION_BANK_MYSQL84.sql`](../lazismu-backend/database/sql/DDL_QUESTION_BANK_MYSQL84.sql) —
   six-table candidate SQL for DBA review only; do not execute as supplied.

Do not include `.env` files, connection strings, passwords, tokens, private
keys, or other credentials in the package or ordinary email.

## Short introduction to the DBA

Please provide the DBA-approved, schema-only MySQL 8.4 DDL and metadata for the
19 Lazismu core tables listed in the attached request. We will compare that
authoritative definition with the Laravel baseline and the attached
source-derived Question Bank candidate. Please also answer the compatibility
questions and confirm the schema version, owner, MySQL version, SQL mode, and
CHECK enforcement state. This request does not authorize changes to any
database; testing will be planned separately after disposable-target approval.

## Expected DBA response

Ask the DBA/schema owner to return:

- `lazismu-core-schema.sql`: approved schema-only DDL for exactly the 19 core
  tables, preserving their actual approved definitions.
- `lazismu-core-schema-metadata.md`: source/provenance, approval, schema
  version/date, application release, MySQL 8.4 version, SQL mode, engine,
  charset/collation, CHECK enforcement, and ownership boundaries.
- `lazismu-core-foreign-keys.csv` or equivalent: every FK by name, local and
  referenced table/columns in order, and `ON DELETE` / `ON UPDATE` actions;
  include the `information_schema.key_column_usage` row count and its scope.
- Written answers to the questions below, including whether the delivered SQL
  is schema-only and whether any application-owned tables already exist.

The DDL must contain no business rows, credentials, database-user/grant
statements, or unrelated tables. If triggers or other objects affect the core
tables, identify them separately with owner and change authority. Do not send
passwords, credentials, or secrets in documents or ordinary email; use the
approved secret-management channel only if a later, separately approved test
requires access details.

## Questions requiring DBA answers

1. Is the artifact the approved definition for exactly these 19 tables?
   Identify the source, approving owner, schema version/date, and intended
   application release.
2. What exact MySQL 8.4 server version and SQL mode does the definition require?
   What are the actual engine, character set, and collation for each table, and
   any column-level overrides?
3. What is the complete definition of `users.id`, `assessment_types.id`,
   `indicators.id`, and `assessments.id`, including signedness and referenced
   keys? Are they compatible with the Question Bank migration's unsigned
   BIGINT references and composite references?
4. What is the exact definition and FK for
   `assessments.assessment_period_id` → `assessment_periods.id`? Is the column
   and FK expected in both the assessment test schema and the separate
   Question Bank test schema? If not, is that an approved architecture
   boundary or schema drift?
5. What are all core FK identities and ordered column mappings? The baseline
   expects 31 `key_column_usage` rows across the whole schema, not 31 verified
   FK identities. Which schema objects contribute those rows, and how does
   the complete named-FK list reconcile with the count?
6. For every CHECK, what is the exact expression and is it enforced? Are there
   ENUMs, generated columns, timestamp precision requirements, defaults,
   unique keys, composite indexes, or referential actions not obvious from
   application source?
7. Which core or supporting tables are managed by another system or owner?
   Are any of `password_reset_tokens`, `cache`, `cache_locks`, `jobs`,
   `job_batches`, `failed_jobs`, `personal_access_tokens`, `migrations`, or
   `assessment_attendance.business_trip_days` already present or externally
   owned?
8. Have `lazismu_assessment_testing` and
   `lazismu_question_bank_testing` each been explicitly approved as isolated,
   disposable, synthetic-data-only targets with an owner and tested
   restore/recreation procedure? A database name alone is not evidence.

## Acceptance checklist

- [ ] Provenance, approving owner, schema version, application release, MySQL
      version, and required SQL mode are recorded.
- [ ] The SQL contains exactly the 19 requested core tables and no row data,
      credentials, grants, or unrelated tables.
- [ ] Every column is documented: name/order, type, length, unsigned,
      precision/scale, nullability, default, generated expression, and
      timestamp precision.
- [ ] PK, unique keys, indexes (including names and column order), FK mappings,
      referential actions, CHECK definitions/enforcement, and ENUM values are
      supplied.
- [ ] Table engines, charsets, collations, and any column overrides are
      supplied.
- [ ] All named FKs are reconciled individually; the baseline's aggregate 31
      key-column-row expectation is reported with query scope and not used as a
      substitute for FK identity validation.
- [ ] Parent-key compatibility for the six Question Bank tables is answered.
- [ ] `assessment_period_id` and its presence/absence across test schemas are
      explicitly resolved or marked unresolved with an owner.
- [ ] Ownership and overlap with Laravel support tables and Question Bank
      tables are identified.
- [ ] No credential or secret is included in attachments or ordinary email.
- [ ] Any unanswered item, mismatch, or unverified server property is marked
      BLOCKED/NOT VERIFIED rather than assumed to pass.

## Work after official DDL is received

Do not execute the following until the DDL is approved, a disposable target is
explicitly authorized, and the restore plan is approved:

1. Review the official DDL, provenance, owner, version, and scope.
2. Compare the exact 19 table names with the Laravel baseline migration.
3. Match all four Question Bank parent tables/keys against the six Question
   Bank table definitions.
4. Reconcile all FK identities/actions, indexes, unique keys, CHECKs, and
   generated columns.
5. Prove the selected test target is disposable and isolated from production
   and shared systems.
6. Approve a backup, restore, and recovery plan for that disposable target.
7. After explicit authorization, validate against the approved disposable
   MySQL 8.4 target.
8. Apply only approved migrations in dependency order after resolving
   duplicate/external ownership.
9. Compare actual schema metadata with the DBA-approved DDL and record drift.
10. Run specifically approved constraint, relationship, transaction, and
    concurrency tests; retain results and target details.

Never use `migrate:fresh`, `db:wipe`, destructive rollback, or a production
database as a shortcut. This package itself authorizes no SQL, migration, or
test execution.

## Email draft

**Subject:** Permintaan DDL resmi MySQL 8.4 — core schema Sistem Asesmen Lazismu

Yth. DBA / Pemilik Schema,

Mohon bantuan menyediakan DDL MySQL schema-only yang telah disetujui untuk 19
tabel core Sistem Asesmen Lazismu, beserta metadata dan provenance sesuai
checklist terlampir. Kami juga memerlukan konfirmasi kompatibilitas parent key
Question Bank dan definisi `assessments.assessment_period_id`, termasuk
perbedaan yang dilaporkan pada dua schema pengujian.

Permintaan ini hanya untuk review dan rekonsiliasi; bukan izin untuk mengubah
database. Mohon jangan menyertakan data bisnis, password, kredensial, atau
secret pada dokumen maupun email biasa. Jika akses pengujian nantinya disetujui,
detail akses dapat dikoordinasikan melalui kanal secret-management resmi.

Terima kasih atas bantuan dan konfirmasinya.

Hormat kami,  
Tim Sistem Asesmen Lazismu
