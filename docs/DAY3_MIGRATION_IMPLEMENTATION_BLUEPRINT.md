# Day 3 — Migration Implementation Blueprint

> **Scope:** Implementation design only. No application, migration, configuration, SQL, database, or test was changed or run for this blueprint.

> **Current schema decision — 2026-12-06:** `docs/DAY3_COMPLETE_DDL_CANDIDATE_MYSQL84.sql`
> is the selected full-schema project reference (32 tables: 19 Core, 7 Laravel
> Support, 6 Question Bank), SHA256
> `E9BD9ADCEDC8DB718BA5ADF8AB6D942F84436B044B4B3B41D7DBE3E3E0000C7D`.
> The CORE DDL remains the 19-table Core reference, SHA256
> `AA83CB9A7BF286764AFE91D9EEF16A8AAEC3BFA616459BA8FA586A242BE7C2B3`.
> The manifest at `lazismu-backend/database/schema/lazismu-core-v1.json`
> describes the full schema despite the legacy filename. Schema selection is
> settled. The final migration chain, shared-environment migration history,
> and existing database parity remain **NOT VERIFIED**; draft activation,
> migration execution, and database writes are **NOT AUTHORIZED**.

## Recommendation

Use Laravel migrations for a new empty database, with one ordered migration per Core table based on the selected full-schema reference and manifest. For a database that already contains the imported DDL, use a separate, one-time adoption command that verifies the entire schema before recording the existing migrations in Laravel's ledger. Never run the ordinary unrecorded migration chain against an imported schema.

Do not edit the existing baseline migration until its migration status has been confirmed for every shared environment. Available repository evidence does **not** prove either that it has run or that it has never run.

## Evidence review and decisions

### Was the baseline used in a shared or production environment?

| Evidence inspected | Finding | What it proves |
|---|---|---|
| Git history for `2026_10_05_000000_baseline_lazismu_schema.php` | The file first appears in commit `aac08d8` (`Add workspace source without SQL data export`, 2026-12-04). No earlier version is present in the available Git refs. | The baseline is new in this checkout's visible history; it does not prove deployment status. |
| Available branches and tags | `main`, `backend`, and `workspace-sync` refs are visible; no tags were found. | No release tag or deployment record was found in the repository. |
| CI/CD and deployment files | No `.github` directory or tracked workflow/pipeline, Docker deployment, Procfile, or equivalent deployment manifest was found. | The repository contains no visible automation proving migrations were run. External CI/CD or manual deployments remain possible. |
| `composer.json` and backend README | Composer `setup` installs dependencies and copies local configuration but does not run migrations. The current working-copy README says the core schema must be approved before staging. | The checked-in setup path does not automatically run this migration. The README is modified in the worktree and is not deployment evidence. |
| `docs/STAGING_SCHEMA_DBA_HANDOFF.md` | It describes a request and validation checklist, and explicitly says it authorizes no database change. | It does not record a completed staging or production deployment. |

**Status: NOT VERIFIED.** No evidence of shared/production use was found in the inspected repository, but Git and documentation cannot establish that no external deployment occurred. Before changing the baseline, obtain sanitized `migrate:status`/migration-ledger evidence from each shared environment, or an explicit owner confirmation that none has run it. Do not query or access those environments as part of this task.

### Historical assessment of the Core source before the 2026-12-06 decision

| Source | Evidence | Decision |
|---|---|---|
| `D:\lazismu-assessment\lazismu-backend\lazismu_assessment_revised.sql` | Located outside the Git checkout and not tracked. A statement-count-only inspection found 19 `CREATE TABLE`, 1 `ALTER TABLE`, and 19 `INSERT INTO` statements. Its source header is reported by the existing source-decision note as claiming MySQL 8.4.3 / HeidiSQL 12.8; that provenance has not been independently approved. | Best available source candidate, but data-bearing and not yet a reproducible, approved project artifact. Do not commit or deploy this file. |
| `docs/DAY3_CORE_DDL_CANDIDATE_MYSQL84.sql` | Schema-only derivative with 19 table definitions and the final score-table alteration represented. Its earlier import into a disposable MySQL 8.4.3 target is evidence of a successful test import, not proof of deployment parity. | The earlier “not canonical” status is superseded for project reference selection: it remains the selected 19-table Core reference. |
| Models and SQLite fixtures | Models indicate application expectations; the fixture is partial and has no production-equivalent MySQL constraints. | Not authoritative replacements for the selected DDL and manifest. |

**Current decision:** the project owner has selected the COMPLETE DDL as the full-schema reference and the CORE DDL as the Core reference. The earlier conclusion above is historical. This selection does not prove that any environment matches the DDL, establish baseline migration history, or authorize migration implementation/execution. Keep the data-bearing source out of implementation and source control; do not infer definitions from models.

### Foreign-key counting detail

The existing baseline counts rows in `information_schema.key_column_usage`, not distinct FK constraints. The reported full schema has **44 FK constraints** (31 core + 13 Question Bank). Five Question Bank FKs are composite and expand the 13 Question Bank constraints to 19 referencing-column rows. Therefore, the full schema's expected count for the baseline's current query is **50 key-column rows**, not 44. The current 31 expectation matches the 31 single-column core FKs only at the intended core checkpoint. Replace count-based validation with exact, table-scoped FK signatures; do not substitute 44 for 31.

## Proposed migration order

Use unique migration filenames and parent-before-child ordering. The proposed core files sort before the existing baseline timestamp so a new install has the core tables when the baseline runs. Confirm the ordering against the actual migration runner before implementation.

| Order | Proposed filename | Table / purpose |
|---:|---|---|
| 1 | `0001_01_01_000000_create_auth_support_tables.php` | `password_reset_tokens` |
| 2 | `0001_01_01_000001_create_cache_table.php` | `cache`, `cache_locks` |
| 3 | `0001_01_01_000002_create_jobs_table.php` | `jobs`, `job_batches`, `failed_jobs` |
| 4 | `2026_10_04_000001_create_roles_table.php` | `roles` |
| 5 | `2026_10_04_000002_create_divisions_table.php` | `divisions` |
| 6 | `2026_10_04_000003_create_assessment_types_table.php` | `assessment_types` |
| 7 | `2026_10_04_000004_create_assessment_periods_table.php` | `assessment_periods` |
| 8 | `2026_10_04_000005_create_users_table.php` | `users` |
| 9 | `2026_10_04_000006_create_employees_table.php` | `employees` |
| 10 | `2026_10_04_000007_create_indicators_table.php` | `indicators` |
| 11 | `2026_10_04_000008_create_assessments_table.php` | `assessments` |
| 12 | `2026_10_04_000009_create_assessment_attendance_table.php` | `assessment_attendance`; the final manifest includes `business_trip_days`, which the existing later migration adds in the fresh-install sequence |
| 13 | `2026_10_04_000010_create_assessment_files_table.php` | `assessment_files` |
| 14 | `2026_10_04_000011_create_assessment_histories_table.php` | `assessment_histories` |
| 15 | `2026_10_04_000012_create_assessment_interviews_table.php` | `assessment_interviews` |
| 16 | `2026_10_04_000013_create_assessment_reviews_table.php` | `assessment_reviews` |
| 17 | `2026_10_04_000014_create_assessment_scores_table.php` | `assessment_scores`, using the final approved definition including its source ALTER/CHECK |
| 18 | `2026_10_04_000015_create_assessment_tests_table.php` | `assessment_tests` |
| 19 | `2026_10_04_000016_create_employee_status_histories_table.php` | `employee_status_histories` |
| 20 | `2026_10_04_000017_create_promotion_details_table.php` | `promotion_details` |
| 21 | `2026_10_04_000018_create_audit_logs_table.php` | `audit_logs` |
| 22 | `2026_10_04_000019_create_notifications_table.php` | `notifications` |
| 23 | `2026_10_05_000000_baseline_lazismu_schema.php` | Core checkpoint; exact handling depends on deployment-history decision below |
| 24 | `2026_10_05_060840_create_personal_access_tokens_table.php` | Sanctum token table |
| 25 | `2026_10_05_130000_add_business_trip_days_to_assessment_attendance.php` | Add `business_trip_days` with its existing unsigned/default definition |
| 26–31 | `2026_11_19_000001_create_questions_table.php` through `2026_11_19_000006_create_assessment_answers_table.php` | Six Question Bank tables, in the existing migration order |
| 32 | `2026_11_22_000001_correct_question_bank_check_constraints.php` | Validate/repair the three named Question Bank CHECK definitions |

This is 19 new core-table migrations plus the 13 existing migration files. The final DDL schema remains 32 application/support tables; the Laravel `migrations` ledger is an additional framework table.

### Baseline handling, gated on deployment history

1. **If owners confirm the baseline has never run in a shared environment:** update `2026_10_05_000000_baseline_lazismu_schema.php` before first release. Keep its 19-table presence checks, remove the schema-wide `key_column_usage` count, and compare the Core FK signatures (table, name, ordered local columns, referenced table/columns, and actions) against the selected manifest. Do not use a count as proof of equivalence.
2. **If the baseline has run anywhere, or its history remains unknown:** do not rewrite that historical migration. Add `2026_10_05_000001_validate_lazismu_core_schema.php` as a forward-only exact Core-manifest check before the token, attendance-extension, and Question Bank migrations. A clean new install must create the selected Core schema before the old baseline runs, so its legacy count sees the intended Core checkpoint. An imported schema must be adopted and have the baseline recorded as already applied; do not execute the old baseline against the complete import.
3. If the available history cannot establish which route applies, stop before altering the baseline. This is an owner decision, not something inferred from the disposable validation database.

## Planned implementation files

### Create

- `lazismu-backend/database/migrations/2026_10_04_000001_create_roles_table.php` through `2026_10_04_000019_create_notifications_table.php` — proposed one-table-per-migration chain, using the selected DDL and manifest after the execution gate is approved.
- `lazismu-backend/database/schema/lazismu-core-v1.json` — already created as the versioned semantic manifest for the selected full 32-table schema; the legacy filename does not limit its scope to Core. Values not declared in the DDL remain explicitly unspecified.
- `lazismu-backend/app/Console/Commands/AdoptImportedLazismuSchema.php` — guarded one-time validator and migration-ledger bootstrap.
- `lazismu-backend/tests/Feature/AdoptImportedLazismuSchemaTest.php` — fail-closed and ledger-state behavior.
- `lazismu-backend/tests/Integration/MySql84MigrationLifecycleTest.php` (or repository-standard equivalent) — real MySQL metadata and both lifecycle paths, enabled only for a newly authorized disposable database.

### Change only after the history gate

- `lazismu-backend/database/migrations/2026_10_05_000000_baseline_lazismu_schema.php` **only if confirmed unreleased/unapplied**; otherwise leave it immutable and add the forward validator described above.
- `lazismu-backend/README.md` or a selected deployment runbook — document the fresh-install and adoption commands, prerequisites, stop conditions, and recovery. The README already has local uncommitted edits; integrate them without replacing or reverting them.
- `lazismu-backend/tests/Feature/InfrastructureMigrationsTest.php` — add coverage only for behaviors not already tested, keeping MySQL-only metadata assertions out of SQLite-only claims.

No `.env`, credentials, current DDL candidate, frontend file, or unrelated migration should be changed as part of this design.

## Example implementation shape

### Core migration (illustrative, not a complete schema definition)

```php
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('roles')) {
            throw new RuntimeException(
                'Cannot create roles: table already exists; verify the migration ledger or use the adoption path.'
            );
        }

        Schema::create('roles', function (Blueprint $table): void {
            $table->engine = 'InnoDB';
            // Declare every approved column, key, index, and constraint here.
        });
    }

    public function down(): void
    {
        throw new LogicException('Core schema migrations are forward-only; recover from an approved snapshot.');
    }
};
```

The real migration must contain the complete approved definition; do not use `IF NOT EXISTS` or silently skip an existing table. Keep `business_trip_days` out of the initial attendance migration so the existing column migration applies once in the normal fresh-install chain. Put the final approved `assessment_scores` definition into its create migration so its source ALTER is not replayed separately.

### Adoption command (control flow)

1. Require MySQL, an explicit expected database identity, and a reviewed manifest version.
2. Read schema metadata only; compare all application tables, columns/defaults, PK/unique/indexes, ordered FK signatures/actions, enforced CHECKs, generated expression/storage, engine, charset and collation where specified.
3. Classify the ledger state:
   - absent or empty: eligible only after the entire schema comparison passes;
   - exactly all expected migration names with no duplicates: re-verify, report “already adopted”, and make no writes;
   - partial, duplicate, or unknown names: fail closed for manual reconciliation.
4. Only after successful preflight, create Laravel's migration repository if missing and record the 32 expected migration filenames through Laravel's migration repository API in one transaction. Do not call migration `up()` methods, import SQL, or modify application rows.
5. Report each schema mismatch by object and stop before ledger writes. Never print connection secrets.

The adoption command should use an explicit expected-database guard so an operator cannot accidentally stamp the wrong target. Do not implement this as a general “ignore existing tables” mode for `migrate`.

## Preventing duplicate migration execution

- Fresh installation uses Laravel's `migrations` repository; unique filenames are required and successful migration names are recorded by Laravel. A second ordinary `migrate` must report no pending migrations and make no schema changes.
- Table-creation migrations fail if their table exists without a corresponding applied record. Do not use `Schema::hasTable()` to turn that mismatch into success.
- The adoption command must recognize only absent/empty or exact-complete ledger states as described above; partial state is an error. It must not add duplicate migration names.
- Serialize deployment migration jobs. Confirm Laravel 13's installed `migrate --isolated` behavior in the command help and use it where supported; otherwise enforce a single deployment lock. Do not run two deploy jobs against the same schema concurrently.
- The adoption preflight must check the existing `business_trip_days` definition, not merely its presence, and verify all three target CHECK constraints before recording their corresponding migrations.

## Compatibility risks

| Risk | Required mitigation |
|---|---|
| Core create migrations are not present in the active chain | The selected DDL and manifest are references, not executable migrations. Keep the chain **NOT VERIFIED** and obtain separate implementation authorization before creating or activating migration files. |
| Legacy baseline may already be applied | Obtain migration status from shared environments before editing; otherwise preserve the file and use a forward validator. |
| `key_column_usage` rows are not FK constraint counts | Validate ordered FK signatures. For this candidate, 44 constraints correspond to 50 KCU rows after composite Question Bank FKs are included. |
| MySQL DDL is not reliably transactional | One core table per migration; stop on first failure; expect a failed DDL operation may leave an object behind. Recover from the approved snapshot or a reviewed forward repair, not blind reruns. |
| MySQL-specific schema features | Validate on MySQL 8.4: enums, enforced CHECKs, generated columns, composite FK requirements, timestamp precision, and FK actions. |
| Server defaults differ | Explicitly approve engine/charset/collation or compare effective metadata under a documented server default policy. |
| Attendance extension can silently accept a wrong existing column | Require exact type/null/default preflight before adoption; keep its single fresh-install migration order. |
| Framework-generated support names/defaults | Render/test against the installed Laravel 13.17-compatible schema grammar and compare resulting MySQL metadata. |
| Adding backdated migration filenames | Verify all shared ledgers first and test `migrate:status` on a clean target; adoption must mark the new files as represented on imported schemas. |

## Disposable MySQL 8.4 test plan

No database test is authorized or run in this task. After explicit approval, use **two new, separately named disposable databases**; do not use production, shared staging, either existing testing database, or `lazismu_day3_validation_20261205`.

### A. Fresh installation path

1. Provision a new isolated MySQL 8.4 database and verify the target name and empty schema.
2. Run the entire migration chain in timestamp order with the designated connection; do not seed data.
3. Run the migration chain a second time. It must report no pending migrations and leave metadata unchanged.
4. Compare semantic metadata with the approved manifest. Expected final candidate metadata: 32 application/support tables plus the Laravel ledger, 44 FK constraints / 50 FK column-usage rows, 26 non-PK unique indexes, 46 non-unique indexes, 18 enforced CHECKs, and 1 generated column.
5. Confirm all 32 migration filenames are recorded once, `business_trip_days` was added once, and no create migration was skipped due to an existing table.
6. Exercise a controlled failure only on a separate fresh disposable database, record any partially created object, and verify the documented recovery process.

### B. Imported-schema adoption path

1. Provision a second isolated disposable MySQL 8.4 database; import only the selected schema DDL there. Confirm 32 application/support tables and no `migrations` ledger.
2. Capture a schema-only metadata snapshot, then run the adoption command with the expected database identity.
3. Verify that only the migration ledger was added; all 32 existing table definitions remain identical to the pre-adoption snapshot.
4. Verify all 32 migration filenames are recorded exactly once and `migrate:status` shows no pending migrations.
5. Run ordinary `migrate` again and compare metadata. It must make no schema changes.
6. Test, each on a disposable target, wrong target name, one missing/extra table, wrong type/default, wrong FK signature/action, missing/unenforced CHECK, generated-column mismatch, empty/partial ledger, and duplicate/unknown ledger row. Every invalid case must exit non-zero and must not stamp migrations.

### PASS / FAIL

| Area | PASS | FAIL / stop |
|---|---|---|
| Deployment history | Every shared environment's baseline status is known, or the baseline is treated as immutable. | Status is guessed from Git, a local disposable DB, or unapproved production access. |
| Schema reference | The selected, versioned full-schema DDL matches the manifest, including explicit-vs-unspecified metadata. | A mismatch is accepted or metadata absent from the source is invented. |
| Migration authorization | The target environment and migration/testing work have explicit separate authorization. | Source selection is treated as permission to execute a migration or database operation. |
| Fresh path | Clean MySQL 8.4 install matches all manifest objects; second `migrate` is a no-op. | Any mismatch, duplicate creation, baseline count failure, or missing ledger record. |
| Adoption path | Full schema passes preflight before ledger write; adoption changes only the ledger; later `migrate` is a no-op. | Existing table migration is executed, partial/unknown ledger is accepted, or schema changes during adoption. |
| Failure handling | Invalid preflight cases stop before writes and report exact differences. | Failure is silent, success-shaped, or leaves migration records for unverified objects. |
| Recovery | Snapshot/restore or a reviewed forward repair is rehearsed on disposable targets. | Recovery relies on `migrate:fresh`, `db:wipe`, blind `rollback`, or deleting ledger rows. |

## Rollback and recovery

- Core schema migrations are forward-only; their `down()` methods should refuse to drop tables containing system data. Do not offer destructive rollback as a deployment recovery plan.
- If a fresh migration run fails, stop and preserve the error and schema metadata. MySQL may have committed earlier DDL statements even though Laravel did not record the failed migration. Do not rerun blindly; compare the target with the manifest, then restore the approved pre-deploy snapshot or apply a reviewed forward repair.
- Adoption must perform no schema/data write before preflight. If ledger logging fails, roll back the logging transaction where supported and inspect the ledger before retrying.
- Never delete adoption ledger rows to undo stamping; Laravel could then try to recreate existing tables. Recover adoption via the pre-adoption snapshot or a reviewed forward repair.
- Production recovery requires the approved snapshot/restore procedure and accounting for application writes after the snapshot. No such operation is authorized by this blueprint.

## Decisions requiring your approval

1. **Migration-chain plan and implementation gate:** schema-source selection is complete; do not select another DDL. Review a conceptual chain plan, then separately authorize or decline creation/activation of Laravel migration files. No such authorization is currently recorded.
2. **Baseline release history:** provide sanitized migration status or owner confirmation for all shared environments. Choose in-place baseline correction only if it has never been applied; otherwise preserve it and add the forward validator.
3. **Fresh-install ownership:** approve Laravel migrations as the mechanism that creates the 19 core tables, rather than importing a SQL dump on each new deployment.
4. **Schema semantics:** approve engine/charset/collation where currently inherited, and the final `assessment_scores` CHECK plus separation of `business_trip_days` into the existing alteration migration.
5. **Adoption authorization:** approve a dedicated adoption command, its exact manifest/version, and a separate disposable MySQL 8.4 target for testing.
6. **Recovery policy:** approve forward-only core migrations with snapshot restore/forward repair, rather than destructive `down()` rollback.

Until shared-environment migration history is known, the conceptual chain plan is reviewed, and separate implementation/testing authorization is granted, do not edit the baseline, activate migration drafts, run the adoption process, use ordinary `php artisan migrate`, or write a database. The source-selection decision is complete and is not an open approval item.
