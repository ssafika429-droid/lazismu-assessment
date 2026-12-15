# Day 3 — Candidate MySQL 8.4 Schema Specification

> **Status update — 2026-12-06:** the project has selected
> `DAY3_COMPLETE_DDL_CANDIDATE_MYSQL84.sql` as its full 32-table reference
> (19 Core, 7 Laravel Support, 6 Question Bank), SHA256
> `E9BD9ADCEDC8DB718BA5ADF8AB6D942F84436B044B4B3B41D7DBE3E3E0000C7D`.
> This document is a historical candidate specification, not the selected
> full-schema artifact. Its earlier claim that Core DDL was pending has been
> superseded for source selection; database parity and migration history remain
> **NOT VERIFIED**.

## Status and scope

This is a source-derived candidate specification, not an approved DDL artifact
and not proof of the schema currently installed on any database. It records
repository-owned objects and the requirements they place on the externally
managed core schema. Do not generate or apply core-table DDL from this document.

The database metadata counts recorded in the project context (Assessment:
22 tables, 31 foreign keys, 8 enforced CHECK constraints; Question Bank:
14 tables, 22 foreign keys, 11 enforced CHECK constraints) were supplied as
prior findings. They were not independently queried or verified for this
document. No database was accessed.

## 1. Historical Core schema status — before project selection

The baseline migration lists these 19 required tables:

1. `roles`
2. `users`
3. `divisions`
4. `employees`
5. `employee_status_histories`
6. `assessment_types`
7. `assessment_periods`
8. `indicators`
9. `assessments`
10. `assessment_scores`
11. `assessment_attendance`
12. `assessment_interviews`
13. `assessment_tests`
14. `assessment_files`
15. `promotion_details`
16. `assessment_reviews`
17. `assessment_histories`
18. `audit_logs`
19. `notifications`

**Historical status: BLOCKED.** At the time this specification was written,
the baseline checked table presence and an aggregate foreign-key count without
defining the Core columns or constraints. The project has since selected the
full DDL and a Core-only DDL reference; see the status update above. This
document remains a historical requirements note and is not the selected DDL
or a migration authorization.

The Question Bank migrations require compatible referenced keys for:

| Parent table | Referenced key | Used by |
|---|---|---|
| `users` | `id` | Question creator/version creator/configuration creator |
| `assessment_types` | `id` | Question Bank configuration |
| `indicators` | `id` | Configuration items and questionnaire snapshots |
| `assessments` | `id` | Assessment questionnaire snapshots |

The application also models `assessments.assessment_period_id` as a nullable
relationship to `assessment_periods.id`. Its actual type, nullability, FK,
referential action, and presence in each database must come from the approved
core DDL, not from this candidate.

## 2. Question Bank — repository-owned candidate

All six migrations set the table engine to InnoDB. IDs declared with
`$table->id()` are unsigned auto-incrementing big integers. Referencing IDs
are declared as unsigned big integers and must be compatible with their
external parent keys. Each `$table->id()` declares the `id` primary key
(MySQL key name `PRIMARY`). The migrations do not declare explicit DEFAULT
values for Question Bank columns; nullable columns are marked below, and
generated columns are described separately. They do not set table-level
charset/collation; only the named `response_type`, `response_type_snapshot`,
and `status` columns explicitly use `utf8mb4_bin`. The migrations declare
`ON DELETE RESTRICT` on their foreign keys but no explicit `ON UPDATE` action.
Confirm effective defaults, charset/collation, and referential actions from
generated DDL or approved metadata before treating them as actual schema.

### `questions`

| Column | Candidate definition |
|---|---|
| `id` | Unsigned auto-incrementing BIGINT primary key |
| `archived_at` | `DATETIME(6) NULL` |
| `created_by` | Unsigned BIGINT, required |
| `created_at`, `updated_at` | `DATETIME(6)`, required |

- Index: `ix_q_created_by` on `created_by`.
- FK: `fk_q_created_by` (`created_by` → `users.id`), `ON DELETE RESTRICT`.
- No application-level prompt column is declared here; prompts are versioned
  in `question_versions`.

### `question_versions`

| Column | Candidate definition |
|---|---|
| `id` | Unsigned auto-incrementing BIGINT primary key |
| `question_id` | Unsigned BIGINT, required |
| `version_number` | Unsigned INT, required |
| `prompt` | TEXT, required |
| `response_type` | `VARCHAR(10) COLLATE utf8mb4_bin`, required |
| `scale_min`, `scale_max` | `DECIMAL(5,2) NULL` |
| `created_by` | Unsigned BIGINT, required |
| `created_at` | `DATETIME(6)`, required |

- Unique: `uq_qv_question_ver` (`question_id`, `version_number`);
  `uq_qv_id_question` (`id`, `question_id`);
  `uq_qv_id_response` (`id`, `response_type`).
- Indexes: `ix_qv_question_created` (`question_id`, `created_at`);
  `ix_qv_created_by` (`created_by`).
- FKs: `fk_qv_question` to `questions.id` and `fk_qv_created_by` to
  `users.id`, both `ON DELETE RESTRICT`.
- CHECKs:
  - `ck_qv_version`: `version_number >= 1`.
  - `ck_qv_response_scale`: either `response_type = 'SCORE'` with both scale
    values non-NULL, `scale_min >= 0`, `scale_max > 0`, and
    `scale_min < scale_max`; or `response_type = 'TEXT'` with both scale
    values NULL.

### `question_bank_configurations`

| Column | Candidate definition |
|---|---|
| `id` | Unsigned auto-incrementing BIGINT primary key |
| `assessment_type_id` | Unsigned BIGINT, required |
| `version_number` | Unsigned INT, required |
| `status` | `VARCHAR(12) COLLATE utf8mb4_bin`, required |
| `published_at` | `DATETIME(6) NULL` |
| `created_by` | Unsigned BIGINT, required |
| `created_at`, `updated_at` | `DATETIME(6)`, required |
| `published_for_type_id` | Nullable virtual generated unsigned BIGINT: assessment type ID only when status is `PUBLISHED`, otherwise NULL |

- Unique: `uq_qbc_type_version` (`assessment_type_id`, `version_number`);
  `uq_qbc_published_type` (`published_for_type_id`).
- Indexes: `ix_qbc_type_status` (`assessment_type_id`, `status`);
  `ix_qbc_created_by` (`created_by`).
- FKs: `fk_qbc_type` to `assessment_types.id` and `fk_qbc_created_by` to
  `users.id`, both `ON DELETE RESTRICT`.
- CHECK: `ck_qbc_status` requires `status IN ('DRAFT', 'PUBLISHED', 'SUPERSEDED')`.
- The generated nullable unique key is intended to limit each assessment
  type to one published configuration while allowing multiple non-published
  rows. Verify this behavior on the target MySQL version.

### `question_bank_configuration_items`

| Column | Candidate definition |
|---|---|
| `id` | Unsigned auto-incrementing BIGINT primary key |
| `configuration_id`, `question_id`, `question_version_id` | Unsigned BIGINT, required |
| `indicator_id` | Unsigned BIGINT NULL |
| `is_required` | BOOLEAN, required |
| `display_order` | Unsigned INT, required |
| `created_at`, `updated_at` | `DATETIME(6)`, required |

- Unique: `uq_qbci_config_question` (`configuration_id`, `question_id`);
  `uq_qbci_id_config_qv` (`id`, `configuration_id`, `question_version_id`);
  `uq_qbci_id_indicator` (`id`, `indicator_id`).
- Indexes: `ix_qbci_config_order` (`configuration_id`, `display_order`, `id`);
  `ix_qbci_qv_question` (`question_version_id`, `question_id`);
  `ix_qbci_indicator` (`indicator_id`).
- FKs: `fk_qbci_configuration` (`configuration_id`) to
  `question_bank_configurations.id`;
  `fk_qbci_version_question` (`question_version_id`, `question_id`) to
  `question_versions(id, question_id)`; optional `indicator_id` to
  `indicators.id` through `fk_qbci_indicator`. All declare
  `ON DELETE RESTRICT`.
- CHECKs:
  - `ck_qbci_required`: `is_required IN (0, 1)`.
  - `ck_qbci_order`: `display_order >= 1`.

### `assessment_question_snapshots`

| Column | Candidate definition |
|---|---|
| `id` | Unsigned auto-incrementing BIGINT primary key |
| `assessment_id`, `configuration_id`, `configuration_item_id`, `question_version_id` | Unsigned BIGINT, required |
| `prompt_snapshot` | TEXT, required |
| `response_type_snapshot` | `VARCHAR(10) COLLATE utf8mb4_bin`, required |
| `is_required_snapshot` | BOOLEAN, required |
| `display_order_snapshot` | Unsigned INT, required |
| `question_scale_min_snapshot`, `question_scale_max_snapshot` | `DECIMAL(5,2) NULL` |
| `indicator_id` | Unsigned BIGINT NULL |
| `indicator_code_snapshot` | `VARCHAR(30) NULL` |
| `indicator_name_snapshot` | `VARCHAR(200) NULL` |
| `indicator_scale_min_snapshot`, `indicator_scale_max_snapshot`, `indicator_weight_snapshot` | `DECIMAL(5,2) NULL` |
| `created_at` | `DATETIME(6)`, required |

- Unique: `uq_aqs_assessment_item` (`assessment_id`, `configuration_item_id`);
  `uq_aqs_id_response` (`id`, `response_type_snapshot`).
- Indexes: `ix_aqs_assessment_order` (`assessment_id`, `display_order_snapshot`, `id`);
  `ix_aqs_assessment_indicator` (`assessment_id`, `indicator_id`);
  `ix_aqs_item_config_version` (`configuration_item_id`, `configuration_id`, `question_version_id`);
  `ix_aqs_item_indicator` (`configuration_item_id`, `indicator_id`);
  `ix_aqs_version_response` (`question_version_id`, `response_type_snapshot`).
- FKs: `fk_aqs_assessment` (`assessment_id`) to `assessments.id`;
  `fk_aqs_item_config_version`
  (`configuration_item_id`, `configuration_id`, `question_version_id`) to
  `question_bank_configuration_items(id, configuration_id, question_version_id)`;
  `fk_aqs_item_indicator` (`configuration_item_id`, `indicator_id`) to
  `question_bank_configuration_items(id, indicator_id)`;
  `fk_aqs_version_response`
  (`question_version_id`, `response_type_snapshot`) to
  `question_versions(id, response_type)`. They declare `ON DELETE RESTRICT`.
- CHECKs:
  - `ck_aqs_required`: `is_required_snapshot IN (0, 1)`.
  - `ck_aqs_order`: `display_order_snapshot >= 1`.
  - `ck_aqs_snapshot_shape`: SCORE requires both question scale values,
    `question_scale_min_snapshot >= 0`, `question_scale_max_snapshot > 0`,
    and min < max; `indicator_id`, code, name, indicator scale values, and
    weight must be non-NULL; indicator min must be >= 0, max > 0, and min <
    max. TEXT requires both question scale values NULL. Its indicator fields
    must either all be NULL when `indicator_id` is NULL, or all be non-NULL
    when `indicator_id` is non-NULL; in the latter case indicator min must
    be >= 0, max > 0, weight non-NULL, and min < max.

### `assessment_answers`

| Column | Candidate definition |
|---|---|
| `id` | Unsigned auto-incrementing BIGINT primary key |
| `snapshot_id` | Unsigned BIGINT, required |
| `response_type` | `VARCHAR(10) COLLATE utf8mb4_bin`, required |
| `score_value` | `DECIMAL(5,2) NULL` |
| `text_value` | TEXT NULL |
| `created_at`, `updated_at` | `DATETIME(6)`, required |

- Unique: `uq_aa_snapshot` (`snapshot_id`).
- Index: `ix_aa_snapshot_response` (`snapshot_id`, `response_type`).
- FK: `fk_aa_snapshot_response`
  (`snapshot_id`, `response_type`) to
  `assessment_question_snapshots(id, response_type_snapshot)`,
  `ON DELETE RESTRICT`.
- CHECK: `ck_aa_shape` requires either SCORE with non-NULL
  `score_value >= 0` and NULL `text_value`, or TEXT with NULL `score_value`
  and non-NULL `text_value`.

### Initial CHECK definitions and correction migration

The six create-table migrations above define nine named CHECKs:
`ck_qv_version`, `ck_qv_response_scale`, `ck_qbc_status`,
`ck_qbci_required`, `ck_qbci_order`, `ck_aqs_required`, `ck_aqs_order`,
`ck_aqs_snapshot_shape`, and `ck_aa_shape`. The three shape CHECKs in the
current create migrations already use the stricter target rules described
above. The create migrations do not specify an `ENFORCED` option.

`2026_11_22_000001_correct_question_bank_check_constraints.php` is MySQL-only.
It recognizes either the target definition or a known older `DRIFTED_*`
definition for `ck_qv_response_scale`, `ck_aqs_snapshot_shape`, and
`ck_aa_shape`. The older versions omit lower-bound checks: `scale_min >= 0`
and `scale_max > 0` for question versions; question/indicator scale bounds
for snapshots; and `score_value >= 0` for answers. Its `up()` verifies MySQL,
required tables/columns, CHECK definitions and `ENFORCED = YES`, then checks
historical rows. It alters only a constraint still using the recognized
drifted definition; a constraint already at the target definition is left
unchanged. The migration does not replace the other six CHECKs.

Its `down()` restores those three constraints to the older, weaker definitions
when they currently have the target definitions; this rollback removes the
added lower-bound protections. It leaves already-drifted definitions as-is.
The migration uses MySQL `information_schema` and
`ALTER TABLE ... DROP CHECK ... ADD CONSTRAINT`. This describes source logic,
not the current database state or a successful MySQL 8.4 run.

## 3. Supporting tables — repository-owned migrations

| Migration scope | Objects and source-defined properties | Dependency/usage note |
|---|---|---|
| Password reset | `password_reset_tokens`: `email` and `token` declared with `string()` and no explicit length, nullable `created_at` timestamp; `email` is `PRIMARY KEY`. | Used by Laravel password reset flow. The effective string length depends on the Laravel schema-builder default; generated metadata was not checked. Migration declares no other index or explicit default. |
| Cache | `cache`: string `key` primary key, required MEDIUMTEXT `value`, required BIGINT `expiration` with index on `expiration`. `cache_locks`: string `key` primary key, required string `owner`, required BIGINT `expiration` with index on `expiration`. | Whether database cache is used depends on runtime configuration. Index names are generated by Laravel's schema builder, not explicitly named in the migration. |
| Queue | `jobs`: auto-incrementing `id`, indexed string `queue`, required LONGTEXT `payload`, unsigned SMALLINT `attempts`, nullable unsigned INT `reserved_at`, required unsigned INT `available_at` and `created_at`. `job_batches`: string primary key `id`, string `name`, required integer `total_jobs`, `pending_jobs`, `failed_jobs`, LONGTEXT `failed_job_ids`, nullable MEDIUMTEXT `options`, nullable integer `cancelled_at` and `finished_at`, required integer `created_at`. `failed_jobs`: auto-incrementing `id`, unique string `uuid`, required string `connection`/`queue`, LONGTEXT `payload`/`exception`, `failed_at` timestamp defaulting to current time; composite index on (`connection`, `queue`, `failed_at`). | Queue index/unique index declarations do not name indexes explicitly; Laravel derives names. Migration `down()` refuses to drop non-empty queue tables. Database queue/worker use must be confirmed for deployment. |
| Sanctum | `personal_access_tokens`: auto-incrementing `id`; `tokenable_type` string and unsigned BIGINT `tokenable_id` with composite index; TEXT `name`; unique string `token` length 64; nullable TEXT `abilities`; nullable timestamps `last_used_at`/`expires_at`, with index on `expires_at`; nullable `created_at`/`updated_at` from `timestamps()`. | Morph, unique, and expiry indexes are declared through Laravel builder methods without explicit names. Supports personal access tokens; stateful SPA session behavior is separate. |
| Attendance extension | Adds `business_trip_days` as NOT NULL unsigned INT, default 0, after `sick`, only if the column is absent. It does not declare a new index or FK. | Requires core `assessment_attendance.sick`; an existing column causes an early return without checking its definition. Rollback deliberately refuses to discard the column. |
| Migration ledger | Framework-managed `migrations` table. | Owned by Laravel migration infrastructure, not a core-table creator in this repository. |

No `sessions` table migration was found in the repository migration inventory.
Confirm the staging session driver before relying on database sessions.

## 4. Dependency order

1. The selected DDL defines the 19-table Core schema; provision it only through
   an implementation path that has separate explicit authorization. The
   baseline does not create it.
2. Laravel auth/cache/queue support migrations are independent of core tables,
   unless DBA confirms any of those tables already exist or are externally
   owned.
3. Run the Core baseline validator only after the target's schema and
   migration history have been checked and execution is authorized.
4. Create `personal_access_tokens`.
5. Add `assessment_attendance.business_trip_days`.
6. Create Question Bank tables in timestamp order:
   `questions` → `question_versions` → `question_bank_configurations` →
   `question_bank_configuration_items` → `assessment_question_snapshots` →
   `assessment_answers`.
7. Apply the CHECK correction after the six Question Bank tables and their
   expected constraints exist.

This is a dependency map, not authorization to run migrations.

## 5. Drift and unresolved decisions

- The baseline's fixed FK row count is not an identity-level schema
  comparison. It can be affected by composite FKs or other foreign keys in
  the schema and cannot prove that the correct FK definitions exist.
- The reported assessment and Question Bank test databases differ around
  `assessment_periods`/`assessments.assessment_period_id`. Source models use
  the default application connection; the separate Question Bank connection
  is explicitly named for testing. The metadata difference may be a test
  fixture boundary or drift. Only approved schema definitions and ownership
  can determine which.
- Reported CHECK totals (8 and 11) and foreign-key totals (31 and 22) are
  aggregate counts, not a named constraint comparison. Reconcile each
  constraint by table, columns, target, action, expression, and enforcement.
- Core signedness, lengths, nullability, defaults, indexes, referential
  actions, generated columns, timestamp precision, engine, and collation
  remain unknown until the DBA provides approved DDL.
- No migration or test was run to establish MySQL 8.4 compatibility.

## 6. Source map

- Core table list and baseline behavior:
  `lazismu-backend/database/migrations/2026_10_05_000000_baseline_lazismu_schema.php`
- Supporting migrations:
  `lazismu-backend/database/migrations/0001_01_01_000000_create_auth_support_tables.php`
  `lazismu-backend/database/migrations/0001_01_01_000001_create_cache_table.php`
  `lazismu-backend/database/migrations/0001_01_01_000002_create_jobs_table.php`
  `lazismu-backend/database/migrations/2026_10_05_060840_create_personal_access_tokens_table.php`
  `lazismu-backend/database/migrations/2026_10_05_130000_add_business_trip_days_to_assessment_attendance.php`
- Question Bank migrations:
  `lazismu-backend/database/migrations/2026_11_19_000001_create_questions_table.php`
  `lazismu-backend/database/migrations/2026_11_19_000002_create_question_versions_table.php`
  `lazismu-backend/database/migrations/2026_11_19_000003_create_question_bank_configurations_table.php`
  `lazismu-backend/database/migrations/2026_11_19_000004_create_question_bank_configuration_items_table.php`
  `lazismu-backend/database/migrations/2026_11_19_000005_create_assessment_question_snapshots_table.php`
  `lazismu-backend/database/migrations/2026_11_19_000006_create_assessment_answers_table.php`
  `lazismu-backend/database/migrations/2026_11_22_000001_correct_question_bank_check_constraints.php`
- Relevant application relation:
  `lazismu-backend/app/Models/Assessment.php`
- MySQL test expectations:
  `lazismu-backend/tests/Feature/MySqlQuestionBankCheckConstraintTest.php`
- DBA handoff requirements:
  `docs/STAGING_SCHEMA_DBA_HANDOFF.md`
