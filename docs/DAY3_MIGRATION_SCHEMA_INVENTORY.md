# Day 3 — Migration Schema Inventory

## Scope and evidence

This inventory covers the 13 PHP files in
`lazismu-backend/database/migrations/`. It describes repository declarations,
not the current structure of any MySQL database. No database or `.env` file
was accessed.

> **Update 2026-12-06:** the project has selected
> `docs/DAY3_COMPLETE_DDL_CANDIDATE_MYSQL84.sql` as the full 32-table reference
> (19 Core + 7 Laravel Support + 6 Question Bank), SHA256
> `E9BD9ADCEDC8DB718BA5ADF8AB6D942F84436B044B4B3B41D7DBE3E3E0000C7D`.
> The 19-table CORE DDL remains a Core-only reference. A static manifest is
> available at `lazismu-backend/database/schema/lazismu-core-v1.json`.
> This resolves source selection only. The final migration chain, active
> migration parity, shared-environment migration history, and existing
> database parity remain **NOT VERIFIED**. No migration draft activation,
> migration execution, or database write is authorized by this decision.

## Migration classification

| Migration | Classification | Objects and source-defined effect |
|---|---|---|
| `2026_10_05_000000_baseline_lazismu_schema.php` | Checks existing schema only | Requires the 19 core tables listed below and checks that the current schema has exactly 31 FK rows in `information_schema`. It does not create core tables, columns, or constraints. |
| `0001_01_01_000000_create_auth_support_tables.php` | Creates table | `password_reset_tokens`: string `email` primary key, string `token`, nullable `created_at` timestamp. |
| `0001_01_01_000001_create_cache_table.php` | Creates tables | `cache` and `cache_locks`; each has a string primary key and indexed signed BIGINT `expiration`. `cache.value` is required MEDIUMTEXT; `cache_locks.owner` is a required string. |
| `0001_01_01_000002_create_jobs_table.php` | Creates tables | `jobs`, `job_batches`, `failed_jobs`; queue and failed-job indexes described below. `down()` refuses to drop non-empty queue tables. |
| `2026_10_05_060840_create_personal_access_tokens_table.php` | Creates table | `personal_access_tokens` with morph columns/index, unique token, nullable abilities and timestamps, nullable indexed expiry timestamp. |
| `2026_10_05_130000_add_business_trip_days_to_assessment_attendance.php` | Alters an existing table conditionally | Adds unsigned INT `business_trip_days NOT NULL DEFAULT 0 AFTER sick` only if the column is absent. If the column exists, its definition is not checked. `down()` refuses to remove it. |
| `2026_11_19_000001_create_questions_table.php` | Creates Question Bank table | `questions`, InnoDB; PK, creator FK and index. |
| `2026_11_19_000002_create_question_versions_table.php` | Creates table and adds constraints | `question_versions`, InnoDB; keys, FKs, and two CHECK constraints. |
| `2026_11_19_000003_create_question_bank_configurations_table.php` | Creates table and adds constraints | `question_bank_configurations`, InnoDB; virtual generated column, keys, FKs, one CHECK. |
| `2026_11_19_000004_create_question_bank_configuration_items_table.php` | Creates table and adds constraints | `question_bank_configuration_items`, InnoDB; keys, composite and single-column FKs, two CHECKs. |
| `2026_11_19_000005_create_assessment_question_snapshots_table.php` | Creates table and adds constraints | `assessment_question_snapshots`, InnoDB; keys, composite FKs, three CHECKs. |
| `2026_11_19_000006_create_assessment_answers_table.php` | Creates table and adds constraints | `assessment_answers`, InnoDB; keys, composite FK, one CHECK. |
| `2026_11_22_000001_correct_question_bank_check_constraints.php` | Alters/validates existing constraints | MySQL-only. Validates three named CHECKs are either known older definitions or target definitions, verifies enforcement and historical rows, and replaces only recognized older definitions for `ck_qv_response_scale`, `ck_aqs_snapshot_shape`, and `ck_aa_shape`. Its rollback can restore weaker definitions. It creates no tables. |

### Core table names checked by the baseline

`roles`, `users`, `divisions`, `employees`,
`employee_status_histories`, `assessment_types`, `assessment_periods`,
`indicators`, `assessments`, `assessment_scores`, `assessment_attendance`,
`assessment_interviews`, `assessment_tests`, `assessment_files`,
`promotion_details`, `assessment_reviews`, `assessment_histories`,
`audit_logs`, and `notifications`.

The baseline only verifies table presence and an aggregate FK count of 31. It
does not identify each FK or compare columns. The selected DDL and static
manifest now provide a project reference for those definitions, but they do
not verify any live database or migration ledger. The baseline's FK-count
behavior still requires reconciliation before it can be considered a safe
schema validator.

## Objects actually declared by create migrations

| Ownership | Tables | Count | Definition status |
|---|---|---:|---|
| Laravel support migrations | `password_reset_tokens`, `cache`, `cache_locks`, `jobs`, `job_batches`, `failed_jobs`, `personal_access_tokens` | 7 | Definitions are declared, but generated names/default framework grammar for shorthand methods require confirmation against generated DDL. |
| Question Bank migrations | `questions`, `question_versions`, `question_bank_configurations`, `question_bank_configuration_items`, `assessment_question_snapshots`, `assessment_answers` | 6 | The selected full-schema source is `docs/DAY3_COMPLETE_DDL_CANDIDATE_MYSQL84.sql`; the focused Question Bank source remains in `lazismu-backend/database/sql/DDL_QUESTION_BANK_MYSQL84.sql`. |
| Core tables required by the baseline | 19 names above | 19 | No core create-table definitions in repository migrations. The selected DDL and manifest define the project reference; a SQLite feature-test fixture still defines only 17 partial core-like tables and is not authoritative. |

### SQLite test fixture — partial schema, not authoritative MySQL DDL

`lazismu-backend/tests/Support/CreatesAssessmentSchema.php` uses
`Schema::connection('sqlite')->create()` to construct 17 core-like tables for
feature tests. It does not define `assessment_files` or `promotion_details`.
The fixture has no declared foreign keys in its core section and no explicit
engine, charset, or collation declarations. Its purpose is to support isolated
SQLite tests; column types, defaults, indexes, timestamps, and constraints
must not be treated as the project's complete MySQL schema.

The same trait has a separate six-table Question Bank SQLite fixture. It is
not the source for MySQL-specific CHECK enforcement, composite-FK behavior, or
DATETIME precision. The production-oriented Question Bank definitions remain
the six MySQL migration files.

The framework-managed `migrations` ledger table is not declared by a checked-in
table-creation migration in this inventory. Do not treat it as one of the
13 tables explicitly created here.

## Constraint and relationship inventory

Counts are taken from the migration declarations, not from a live database.

| Object type | Support migrations | Question Bank migrations | Repository-declared total |
|---|---:|---:|---:|
| Tables created | 7 | 6 | 13 |
| Primary keys | 7 | 6 | 13 |
| Non-primary unique keys | 2 | 11 | 13 |
| Ordinary indexes | 6 | 14 | 20 |
| Foreign keys | 0 | 13 | 13 |
| CHECK constraints in target create definitions | 0 | 9 | 9 |
| Generated columns | 0 | 1 | 1 |

Index names in support migrations are generated from Laravel's schema-builder
conventions and are not explicitly supplied in PHP. The SQL candidate uses the
conventional names, subject to confirmation with generated DDL.

### Question Bank foreign keys

All 13 declarations use `restrictOnDelete()`; no explicit `ON UPDATE` action
is declared.

| Constraint | Local columns | Referenced table and columns |
|---|---|---|
| `fk_q_created_by` | `questions.created_by` | `users(id)` |
| `fk_qv_question` | `question_versions.question_id` | `questions(id)` |
| `fk_qv_created_by` | `question_versions.created_by` | `users(id)` |
| `fk_qbc_type` | `question_bank_configurations.assessment_type_id` | `assessment_types(id)` |
| `fk_qbc_created_by` | `question_bank_configurations.created_by` | `users(id)` |
| `fk_qbci_configuration` | `question_bank_configuration_items.configuration_id` | `question_bank_configurations(id)` |
| `fk_qbci_version_question` | `question_bank_configuration_items.(question_version_id, question_id)` | `question_versions(id, question_id)` |
| `fk_qbci_indicator` | `question_bank_configuration_items.indicator_id` | `indicators(id)` |
| `fk_aqs_assessment` | `assessment_question_snapshots.assessment_id` | `assessments(id)` |
| `fk_aqs_item_config_version` | `assessment_question_snapshots.(configuration_item_id, configuration_id, question_version_id)` | `question_bank_configuration_items(id, configuration_id, question_version_id)` |
| `fk_aqs_item_indicator` | `assessment_question_snapshots.(configuration_item_id, indicator_id)` | `question_bank_configuration_items(id, indicator_id)` |
| `fk_aqs_version_response` | `assessment_question_snapshots.(question_version_id, response_type_snapshot)` | `question_versions(id, response_type)` |
| `fk_aa_snapshot_response` | `assessment_answers.(snapshot_id, response_type)` | `assessment_question_snapshots(id, response_type_snapshot)` |

The core parent-key definitions (`users`, `assessment_types`, `indicators`,
`assessments`) are not supplied by these Question Bank migrations and must be
compared with the selected Core DDL/manifest. This is a static reference;
environment parity remains **NOT VERIFIED**.

### Question Bank unique keys, indexes, CHECKs, and generated column

- **Unique keys (11):** `uq_qv_question_ver`, `uq_qv_id_question`,
  `uq_qv_id_response`, `uq_qbc_type_version`, `uq_qbc_published_type`,
  `uq_qbci_config_question`, `uq_qbci_id_config_qv`, `uq_qbci_id_indicator`,
  `uq_aqs_assessment_item`, `uq_aqs_id_response`, `uq_aa_snapshot`.
- **Ordinary indexes (14):** `ix_q_created_by`, `ix_qv_question_created`,
  `ix_qv_created_by`, `ix_qbc_type_status`, `ix_qbc_created_by`,
  `ix_qbci_config_order`, `ix_qbci_qv_question`, `ix_qbci_indicator`,
  `ix_aqs_assessment_order`, `ix_aqs_assessment_indicator`,
  `ix_aqs_item_config_version`, `ix_aqs_item_indicator`,
  `ix_aqs_version_response`, `ix_aa_snapshot_response`.
- **CHECKs (9):** `ck_qv_version`, `ck_qv_response_scale`,
  `ck_qbc_status`, `ck_qbci_required`, `ck_qbci_order`,
  `ck_aqs_required`, `ck_aqs_order`, `ck_aqs_snapshot_shape`,
  `ck_aa_shape`.
- **Generated column (1):** `question_bank_configurations.published_for_type_id`
  is a nullable virtual generated unsigned BIGINT derived from
  `IF(status = 'PUBLISHED', assessment_type_id, NULL)`.

The six create migrations declare the nine target CHECKs. The correction
migration handles only the three shape CHECKs named above, accepts only the
known weaker/target forms, validates historical rows, and checks
`information_schema` reports `ENFORCED = YES`. This source behavior does not
prove that any current database has those definitions.

## Selected schema reference and migration-reconciliation points

1. The source selection is complete. Use the COMPLETE DDL and its manifest as
   the static reference; do not request another Core DDL choice.
2. The selected source, not the baseline or SQLite fixture, is the reference
   for parent-key definitions and the `assessments`/`assessment_periods`
   relationship. A future migration chain must preserve those definitions;
   this does not establish that a database currently matches them.
3. Map all seven Laravel Support tables in the selected 32-table scope. Their
   runtime use, ownership, and Laravel-generated SQL details still require
   separate migration-chain review; do not silently omit them from the
   selected schema scope.
4. The selected manifest records the final `business_trip_days` definition.
   The existing conditional migration does not validate an already-present
   column's definition, so the future chain/adoption plan must account for
   that behavior without claiming existing database parity.
5. Create Question Bank tables in dependency order:
   `questions` → `question_versions` → `question_bank_configurations` →
   `question_bank_configuration_items` → `assessment_question_snapshots` →
   `assessment_answers`.
6. Review the CHECK correction only against the selected manifest. Any
   runtime validation still requires a separately authorized, isolated
   target.

No steps above authorize a database operation.

## Status summary

| Area | Status | Evidence |
|---|---|---|
| Migration inventory | PASS | All 13 migration files classified by source declarations. |
| Core DDL reference | PASS | The selected COMPLETE DDL and static manifest define the 19 Core tables; this is not evidence of live database parity. |
| Core migration definitions | NOT VERIFIED | No active Core create-table migrations are present; the selected DDL/manifest is a reference, not an executable migration chain. |
| Final migration chain | NOT VERIFIED | A complete, authorized Laravel chain for all 32 tables has not been finalized. |
| Shared-environment migration history | NOT VERIFIED | No sanitized migration-status evidence for each shared environment is recorded here. |
| Question Bank source inventory | PASS | Six create migrations declare 6 tables, 13 FKs, 11 non-primary unique keys, 14 ordinary indexes, 9 CHECKs, and 1 generated column. |
| Laravel support SQL rendering | WARNING | The migration methods are identified; default string length, inferred index names, and exact framework grammar should be confirmed from generated DDL. |
| Current MySQL schema parity | NOT VERIFIED | No database metadata was accessed. |
| MySQL 8.4 compatibility | NOT VERIFIED | No MySQL server was used. |
