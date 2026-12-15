# Day 3 — Migration Remediation Implementation Plan

> **Implementation gate:** The project has selected its full-schema DDL reference. Do not execute migration work or tests until relevant migration history is known and the target-specific implementation/testing is explicitly authorized.

**Goal:** Make fresh Laravel installations and adoption of an already-imported Lazismu schema safe, explicit, and independently verifiable.

**Architecture:** Laravel migrations are the source for new installations, including approved definitions for all 19 core tables. A separate, one-time adoption command validates an imported schema against a checked-in manifest before it creates or fills Laravel's migration ledger; normal migrations then handle only future changes.

**Tech Stack:** Laravel migrations and Artisan, PHP, MySQL 8.4, PHPUnit, MySQL `information_schema`.

---

## Status and recommendation

This is a plan only. No application, migration, configuration, DDL, or database was changed or tested for this task.

> **Schema decision — 2026-12-06:** `docs/DAY3_COMPLETE_DDL_CANDIDATE_MYSQL84.sql`
> is the selected full 32-table project reference, SHA256
> `E9BD9ADCEDC8DB718BA5ADF8AB6D942F84436B044B4B3B41D7DBE3E3E0000C7D`.
> `docs/DAY3_CORE_DDL_CANDIDATE_MYSQL84.sql` remains the Core-only 19-table
> reference, SHA256
> `AA83CB9A7BF286764AFE91D9EEF16A8AAEC3BFA616459BA8FA586A242BE7C2B3`.
> The manifest is `lazismu-backend/database/schema/lazismu-core-v1.json`.
> Source selection is no longer an open decision; this does not authorize a
> migration, database write, or test.

**Recommendation:** Maintain two explicitly different workflows:

1. **Fresh install:** Run the complete Laravel migration chain only after authorization. Add real, ordered migrations for the 19 core tables from the selected full-schema reference and manifest. Keep the existing support and Question Bank migrations. Make the baseline validate the core checkpoint only, not the total number of foreign keys in an arbitrarily complete schema.
2. **Imported schema adoption:** Do not run the regular migration chain against an unrecorded DDL import. Use a one-time, fail-closed adoption command to verify the complete schema and then record every migration already represented by it in Laravel's `migrations` ledger. After adoption, regular `migrate` runs only unapplied future migrations.

Do **not** solve this by changing the baseline's expected FK total from 31 to 44. The baseline runs before the Question Bank migrations on a fresh install, where 31 core FKs is the relevant checkpoint. The imported database already contains all 44 FKs and all 13 migration-created tables, so the regular chain must not attempt to create those tables again.

## Evidence and root cause

- The baseline at `lazismu-backend/database/migrations/2026_10_05_000000_baseline_lazismu_schema.php` checks 19 core table names using `Schema::hasTable()`, then counts every FK in the active schema and requires exactly 31.
- It does not create core tables or validate core columns, keys, FK identities/actions, CHECKs, or generated columns.
- In the tested full DDL import, 31 FKs belong to the core schema and 13 to Question Bank, for 44 total. The global count therefore cannot serve as a full-schema adoption check.
- The migration inventory contains 13 files in total. Three support-table migrations create 7 Laravel support tables; six Question Bank migrations create 6 Question Bank tables. All 13 tables were present in the imported schema. `business_trip_days` is an additional column migration.
- The imported DDL does not create Laravel's `migrations` ledger. With no ledger entries, Laravel treats existing support and Question Bank create migrations as unapplied and may fail on already-existing tables before it reaches the baseline.
- The 19 core tables have no complete Laravel create-table migrations in the inspected migration set. The baseline's existence check is not a substitute for their definitions.
- The validation DDL target has 32 application/support tables. Laravel's migration ledger is an additional framework table and is not part of that 32-table DDL count.

## Options and risks

| Option | Fresh install | Imported schema | Risk / decision |
|---|---|---|---|
| Keep the current baseline and only change `31` to `44` | Fails as a coherent design: the baseline runs before Question Bank creates its FKs. | Still unsafe: earlier support migrations will try to create tables that already exist. | **Reject.** A new global number only hides the ordering error and does not adopt migration history. |
| Continue importing DDL for every environment, then run ordinary `migrate` | Requires manually resolving a ledger and migration ordering even for a new database. | Collides with existing create migrations unless every represented migration is recorded first. | **Do not use as the standard install path.** DDL remains useful as a reviewed reference and adoption source. |
| Add core create migrations; use ordinary `migrate` only on empty databases | Provides a repeatable Laravel-managed install after definitions from the selected reference are encoded and the migration change is authorized. | Does not by itself make an imported schema safe to migrate. | **Required for fresh installs.** Added core definitions must match the selected manifest exactly; do not infer missing definitions. |
| Add separate install/adoption procedures with a verified ledger bootstrap | Runs the same ordered migration set on a clean disposable database. | Validates the whole imported schema, then records represented migrations without rerunning their `up()` methods. | **Recommended.** More controlled than manual ledger edits; the adoption command must fail before writing if anything is ambiguous. |

Using separate migration directories alone is not sufficient: Laravel still needs accurate ledger entries for the already-present migration files. Keep one authoritative migration history and separate the workflow through an explicit adoption command.

## Recommended design details

### Fresh, empty database

1. Use the already-selected full-schema DDL and manifest as the project reference. Do not ask the owner to select between CORE and COMPLETE again. Before implementation, establish the target environment's migration history and obtain separate authorization for the migration chain.
2. Add Laravel create migrations for all 19 core tables. Preserve the approved types, signedness, nullability, defaults, keys, FK columns/actions, indexes, CHECKs, generated column, and engine/charset/collation decisions. Order parent tables before dependents; split FK additions into later migrations only where dependency ordering requires it.
3. Ensure core-table migrations sort before the existing baseline migration. Do not add a competing default Laravel `users` migration: `users` is part of the Lazismu core schema.
4. Keep the baseline as a checkpoint, not a Core schema definition. Replace its schema-wide FK count with a Core-scoped verification based on the selected manifest (ideally exact FK signatures, not just a count), and keep useful missing-table diagnostics. Do not include the later 13 Question Bank FKs in that Core checkpoint.
5. Continue with support migrations, token support, `business_trip_days`, Question Bank creation, and the CHECK correction in dependency order. Verify the migration order against the filenames before running it.

### Existing database created from the DDL import

1. Target only a separately authorized disposable database. The current `lazismu_day3_validation_20261205` is evidence from the prior task; this plan does not authorize changing or reusing it for tests.
2. Before writing anything, require an explicit expected database name/connection and validate the full schema against the versioned manifest derived from the selected DDL. Compare all 32 non-ledger tables, columns and defaults, PK/unique/index definitions, ordered FK columns and actions, CHECKs, generated-column expression, and engine/charset/collation only where declared or fixed by an approved policy.
3. Require the migration ledger to be absent or empty. If it contains partial or unknown history, stop for manual reconciliation; never silently fill gaps or overwrite rows.
4. Only after every precondition passes, create the Laravel migration repository if missing and transactionally record each migration represented by the imported schema. This includes the approved core-create migrations, baseline checkpoint, support/table migrations, `business_trip_days`, Question Bank migrations, and the CHECK correction—but only where the manifest confirms the corresponding definitions are already present.
5. If ledger recording fails, roll back the ledger rows as one transaction where supported, report the error, and stop. An empty `migrations` table may remain after repository creation; rerun only after checking its state.
6. Confirm `migrate:status` reports the represented migrations as applied, then run ordinary `migrate` on the same disposable target and verify it makes no schema changes. The adoption command must never import SQL or modify application data.

The adoption validator must compare semantic metadata rather than raw `SHOW CREATE TABLE` text, because MySQL normalizes expressions and displays implicit defaults differently. A count-only check is not enough. Keep the expected database safeguard and mismatch report explicit; do not print connection secrets.

### Migration-specific cautions

- `2026_10_05_130000_add_business_trip_days_to_assessment_attendance.php` returns when the column exists but does not check whether its type/default matches. Adoption must verify the exact column definition before stamping this migration.
- `2026_11_22_000001_correct_question_bank_check_constraints.php` changes CHECK constraints with MySQL DDL. Adoption may mark it applied only after verifying all three target definitions are present and enforced.
- Several Question Bank migrations have data-aware `down()` guards; the baseline and `business_trip_days` migration refuse rollback. Do not treat `migrate:rollback` as a general production recovery mechanism.
- Before changing any already-named migration file, inspect migration history for every shared environment. If it has run anywhere, preserve its historical behavior and use a forward migration or a clearly gated new-install path instead of rewriting history.

## Files to change in the implementation phase

1. **Create** `lazismu-backend/database/migrations/2026_10_04_*_create_lazismu_core_*.php` (one or more ordered files). Use names that sort before the baseline only after confirming no released migration history is being rewritten. These files must define the 19 core tables from the approved source, not from assumptions in models or the partial SQLite test fixture.
2. **Modify or supersede safely** `lazismu-backend/database/migrations/2026_10_05_000000_baseline_lazismu_schema.php` so it validates the Core checkpoint only. First determine whether this migration has run in any deployed/shared environment; if so, avoid rewriting its historical behavior.
3. **Use and review** `lazismu-backend/database/schema/lazismu-core-v1.json` as the semantic manifest for the selected full 32-table schema. Its legacy filename does not restrict its scope to Core. Do not infer unspecified defaults or server-dependent collations.
4. **Create** `lazismu-backend/app/Console/Commands/AdoptImportedSchema.php`. Register it using the existing Artisan command discovery/routing convention if needed. It must validate first, fail closed for a wrong target or partial ledger, and record only migration names proven to be represented by the manifest.
5. **Add tests** in `lazismu-backend/tests/Feature/InfrastructureMigrationsTest.php` for baseline/core-checkpoint behavior where the test backend can faithfully cover it, and add focused adoption-command tests in `lazismu-backend/tests/Feature/AdoptImportedSchemaCommandTest.php`. MySQL-specific metadata behavior must also be tested against a disposable MySQL 8.4 instance; SQLite tests alone cannot prove it.
6. **Update** the backend deployment/database instructions, including `lazismu-backend/README.md` or the database runbook selected by the team, with separate fresh-install and adoption procedures and the required stop conditions.

Do not edit `.env`, connection settings, the existing DDL candidates, or any unrelated frontend files as part of this remediation.

## Implementation order

1. **Inventory deployment history:** determine whether the baseline and any other listed migration have run in a shared environment. Record the result; do not assume the disposable DB represents deployment history.
2. **Confirm execution gate:** establish migration history for each relevant environment and obtain explicit authorization for the intended target and migration work. The schema reference selection is already set.
3. **Review the semantic manifest:** validate expected metadata for all 32 DDL tables and migration-history mapping. Keep undeclared engine/charset/collation values distinct from known values, and review target CHECK enforcement and generated-column details.
4. **Add core create migrations:** translate only approved definitions, in FK dependency order; add tests for the emitted structure.
5. **Repair the baseline checkpoint:** validate the core schema independently of unrelated Question Bank FKs. Confirm new-install ordering reaches it with the core present and before Question Bank tables are added.
6. **Implement adoption command:** validate target identity, exact schema, and empty/absent ledger before any writes; record known migration names in one transaction; emit clear mismatch details without secrets.
7. **Test both paths independently:** use two newly authorized disposable MySQL 8.4 databases, never the main, testing, or existing validation databases.
8. **Review and document:** compare both resulting schemas to the approved manifest, review the migration ledger and failure behavior, then update the runbook. Do not deploy until all PASS criteria below hold.

## Disposable-database test procedure

These are future test steps, not commands authorized or run for this plan.

### Scenario 1 — clean installation

1. Obtain explicit authorization and create a fresh, isolated disposable MySQL 8.4 database with a name reserved for this test.
2. Verify it is empty and that the Laravel connection points to that exact database. Do not use production, testing, or the existing Day 3 validation database.
3. Run the complete migration chain with `php artisan migrate --database=<disposable-connection>`; do not run seeders.
4. Verify the 32 application/support tables, all expected columns and constraints, and the additional Laravel `migrations` ledger. Check every migration is recorded once and no table was created twice.
5. Compare semantic metadata against the approved manifest, including all 44 expected FKs after Question Bank migrations, all CHECK enforcement, and the generated column.
6. Repeat in a newly empty disposable database after a simulated migration failure to confirm the documented recovery path, not an unsafe automatic rollback.

### Scenario 2 — imported-schema adoption

1. Obtain separate authorization and provision another fresh disposable database.
2. Import only the selected DDL into that database. Confirm all 32 tables and expected metadata; confirm the Laravel `migrations` ledger is absent.
3. Run the adoption command with the explicit expected database identity. It must validate before creating the ledger, then record each matching migration once.
4. Verify the non-ledger schema is unchanged, every expected migration reports applied, and the ledger contains no duplicate or unknown migration names.
5. Run ordinary `php artisan migrate --database=<disposable-connection>` and verify it reports no pending schema work and changes no schema.
6. In separate disposable runs, test fail-closed behavior for a missing/extra table, a column/default mismatch, an FK/action mismatch, a missing or unenforced CHECK, a generated-column mismatch, a wrong expected database name, and a partial/non-empty ledger. Every case must return non-zero and must not stamp migrations.

Avoid `migrate:fresh`, `db:wipe`, or manual ledger edits in shared environments. Any cleanup of a disposable test database is a separate, explicitly authorized operation.

## Rollback and recovery

- **Before either workflow:** take and verify a restorable backup/snapshot of the disposable test target. For a real deployment, require the normal approved backup and recovery procedure before migration.
- **Fresh-install test failure:** stop at the first failure and preserve logs/metadata for diagnosis. Do not use `migrate:rollback` blindly; baseline/business-trip migrations are intentionally non-reversible and Question Bank DDL may already have committed because MySQL DDL is not generally transactional. Re-test on a newly authorized disposable database after the fix.
- **Adoption preflight failure:** no ledger write is allowed. Leave the imported schema untouched and resolve the mismatch from the approved source.
- **Adoption ledger-write failure:** ensure the row transaction rolled back; inspect the ledger before any retry. Do not remove schema objects or manually edit a partial ledger as an automatic repair.
- **Production recovery:** use the approved snapshot restore or a reviewed forward-fix migration. Do not promise rollback through Laravel `down()` for this schema, and do not restore a schema snapshot without accounting for application writes made after the snapshot.
- **Adoption rollback:** do not delete the migration ledger rows to “undo” adoption; that would make Laravel attempt to recreate existing tables. Recovery is restore from the pre-adoption snapshot or a separately reviewed forward repair.

## PASS / FAIL criteria

| Check | PASS | FAIL / stop |
|---|---|---|
| Schema reference | The selected COMPLETE DDL and a valid manifest cover 32 tables with 19+7+6 groups and the recorded source hash. | The manifest does not match the selected source or invents values absent from the DDL. |
| Fresh install | A clean disposable MySQL 8.4 target migrates successfully in dependency order; expected schema and ledger match the manifest. | Any missing/duplicate object, mismatch, baseline FK-count error, or unrecorded migration. |
| Baseline | It checks only the approved core checkpoint and validates expected FK identity/signature, independent of the later Question Bank FK set. | It compares a schema-wide total to 31 or merely treats table existence as schema validation. |
| Adoption preflight | Exact target identity, all 32-table semantic manifest, and absent/empty ledger are verified before any write. | Any drift, unknown object, wrong target, or partial ledger is silently accepted. |
| Adoption result | All and only represented migration names are recorded once; non-ledger schema remains unchanged; ordinary `migrate` has no pending work. | A create migration is rerun, an unverified migration is stamped, ledger is partial/duplicated, or schema changes unexpectedly. |
| Failure safety | Negative cases exit non-zero before stamping and report the exact mismatch without secrets. | A failed validation writes ledger rows or produces a success-shaped result. |
| Rollback/recovery | Disposable recovery and production snapshot/forward-fix procedure are documented and rehearsed. | Safety depends on `migrate:rollback`, blind ledger edits, or destructive cleanup. |

## Next implementation decision

First obtain sanitized migration-status evidence for each relevant shared environment. Then request explicit authorization for a named disposable target and migration implementation/testing. The DDL source selection is settled; do not request it again. Until both fresh-install and adoption paths are validated on separately authorized disposable MySQL 8.4 databases, an imported database is **not ready for ordinary Laravel migration deployment**.
