# Database migration review

## Read-only findings

The latest metadata check selected `lazismu_assessment` and made no schema or
data changes. The `migrations` table records these migrations as applied:

- `0001_01_01_000000_create_auth_support_tables`
- `2026_10_05_000000_baseline_lazismu_schema`
- `2026_10_05_060840_create_personal_access_tokens_table`

The live schema is missing `assessment_attendance.business_trip_days`, all six
Question Bank tables, and the queue tables. The effective application settings
use file cache and file sessions, but a database queue. No queued job dispatch
was found in `app`; the queue tables are prerequisites before database-backed
jobs or failure recording are used.

## Recommended pending order

Follow migration timestamps and do not rerun the applied baseline:

1. `0001_01_01_000001_create_cache_table` creates `cache` and `cache_locks`.
   They are not required while the cache driver remains `file`; a regular
   `migrate` run will still apply this pending framework migration.
2. `0001_01_01_000002_create_jobs_table` creates `jobs`, `job_batches`, and
   `failed_jobs`. It is required before dispatching jobs with the database
   queue or recording database-backed failed jobs. Its rollback now refuses
   to drop any of these tables while they contain queued, batched, or failed
   job data.
3. `2026_10_05_130000_add_business_trip_days_to_assessment_attendance` adds an
   unsigned integer column with default `0`. The current attendance API and
   model use this column.
4. Apply the six Question Bank migrations in timestamp order: questions,
   question versions, configurations, configuration items, assessment
   snapshots, then answers. They rely on the baseline users, assessment types,
   indicators, and assessments tables. Their foreign keys and MySQL CHECK
   constraints protect immutable question/version relationships and answer
   shapes.
5. Apply `2026_11_22_000001_correct_question_bank_check_constraints` last. It
   requires the Question Bank tables and checks current constraints and
   existing rows before replacing only recognized CHECK definitions.

The Question Bank migrations use MySQL-specific DDL, generated columns,
composite foreign keys, and CHECK constraints. SQLite tests do not establish
their MySQL compatibility; run the MySQL-specific suite only after the
dedicated testing database has been independently verified. No migration
creates or publishes a Question Bank configuration; SDA must prepare and
publish one after the schema is approved and available.

## Approval boundary

This document is a review, not an instruction to apply migrations. Back up
and review the target schema, migration status, and expected DDL effects before
requesting approval to change `lazismu_assessment`. No migration or seeder was
run while preparing it.
