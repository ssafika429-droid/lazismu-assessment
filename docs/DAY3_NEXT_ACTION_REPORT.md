# Day 3 — Schema Source Trace and Next Actions

> **Status update — 2026-12-06:** source selection is complete. The selected
> full-schema reference is `docs/DAY3_COMPLETE_DDL_CANDIDATE_MYSQL84.sql`
> (32 tables: 19 Core + 7 Laravel Support + 6 Question Bank), SHA256
> `E9BD9ADCEDC8DB718BA5ADF8AB6D942F84436B044B4B3B41D7DBE3E3E0000C7D`.
> The CORE DDL remains a 19-table Core-only reference with SHA256
> `AA83CB9A7BF286764AFE91D9EEF16A8AAEC3BFA616459BA8FA586A242BE7C2B3`.
> The manifest is at `lazismu-backend/database/schema/lazismu-core-v1.json`.
> Earlier recovery/reconciliation actions below are historical and superseded
> where they ask to locate or select a canonical DDL. The remaining gate is
> the migration chain, shared-environment history, and existing database
> parity, all **NOT VERIFIED**. No migration draft activation, migration run,
> or database write is authorized.

## Summary

The project has selected `docs/DAY3_COMPLETE_DDL_CANDIDATE_MYSQL84.sql` as the
full 32-table schema reference, and its static manifest is available at
`lazismu-backend/database/schema/lazismu-core-v1.json`. The earlier finding
that a complete Core DDL reference was unavailable is superseded by this
decision. The selection establishes the reference only: it does not prove
active migrations implement it, that a database matches it, or that migration
execution is authorized.

The original data-bearing `lazismu_assessment_revised.sql` and its backup are
still distinct from the selected schema-only reference; their absence from
this checkout does not reopen schema selection. No database or `.env` was
accessed, and no SQL, migration, seeder, or test suite was executed.

## Schema sources found

| Source | What it actually defines | Limits / status |
|---|---|---|
| `docs/DAY3_COMPLETE_DDL_CANDIDATE_MYSQL84.sql` | Selected static reference for 32 tables: 19 Core, 7 Laravel Support, 6 Question Bank. | Source selection is complete. Its header still says candidate; selection does not authorize migration execution or prove live database parity. |
| `lazismu-backend/database/schema/lazismu-core-v1.json` | Manifest of the selected full schema, with source identity and hash. | Static reference only; not a migration ledger or evidence of environment state. |
| `lazismu-backend/database/migrations/2026_10_05_000000_baseline_lazismu_schema.php` | Lists all 19 core table names; checks `Schema::hasTable()` for each and checks only that the schema-wide FK row count is 31. | **Checker only.** It does not create core tables or define their columns, keys, or FK identities. |
| `lazismu-backend/tests/Support/CreatesAssessmentSchema.php` | Builds 17 core-like tables with `Schema::connection('sqlite')->create()` for isolated feature tests. | **Partial SQLite fixture.** No core-section FK declarations; no engine/charset/collation; `assessment_files` and `promotion_details` are absent. Fixture choices are not proof of production MySQL definitions. |
| The same test trait's `createQuestionBankAssessmentSchema()` | Builds six simplified Question Bank tables for SQLite feature tests. | **Test fixture only.** It differs from production migrations in details such as nullability and timestamp declarations and does not declare the production CHECK/FK structure. |
| 13 files under `lazismu-backend/database/migrations/` | Seven support tables, six complete Question Bank table definitions, a conditional `business_trip_days` alteration, a CHECK correction, and the core baseline checker. | **No complete core-table creation migration found.** |
| `docs/DAY3_DDL_CANDIDATE_MYSQL84.sql` and `lazismu-backend/database/sql/DDL_QUESTION_BANK_MYSQL84.sql` | Migration-derived support/Question Bank subsets. | These are not the full-schema reference. Core definitions are in the selected COMPLETE DDL and manifest. |
| Models, API documentation, service code, and test fixtures | Describe application fields, relationships, and behavior used by code/tests. | Useful corroboration, but not a complete source for core SQL types, defaults, indexes, FK actions, CHECKs, engine, or collation. |

### Project SQL file and history

At the time of the historical search, the repository had only the two
migration-derived SQL candidates listed above. The selected COMPLETE DDL is
now also present. `lazismu-backend/lazismu_assessment_revised.sql` and
`lazismu_assessment_original_backup.sql` are not present in the working tree,
tracked `HEAD`, or the Git refs/objects searched. Older documents cite the
revised SQL path, including `docs/project/NEXT_IMPLEMENTATION_GAP_ANALYSIS.md` and
`docs/security/EMPLOYEE_DATA_PRIVACY_AND_ROLE_AUTHORIZATION_AUDIT.md`; those citations
show that the original data-bearing file was previously discussed, not that
it is currently available for inspection. This does not affect the selected
COMPLETE DDL reference.

The schema-related history available for this checkout includes commit
`aac08d8` (`Add workspace source without SQL data export`). Its migration and
source additions do not include the original data-bearing
`lazismu_assessment_revised.sql`. The selected COMPLETE DDL is a separate
schema-only project reference. This historical conclusion is limited to
repository content and history available in this checkout; it does not claim
that no copy of the original SQL exists elsewhere in the project team's
archives.

## Status of all 19 core tables

All names below appear in the baseline and the selected COMPLETE DDL. The
manifest contains their static definitions. The SQLite fixture is partial:
17 tables have simplified declarations, while `assessment_files` and
`promotion_details` are absent from that fixture. This does not imply the
selected DDL is missing.

| Core table | Baseline presence check | SQLite fixture definition | Selected COMPLETE DDL (static reference) |
|---|---|---|---|
| `roles` | Yes | Partial | DEFINED |
| `users` | Yes | Partial | DEFINED |
| `divisions` | Yes | Partial | DEFINED |
| `employees` | Yes | Partial | DEFINED |
| `employee_status_histories` | Yes | Partial | DEFINED |
| `assessment_types` | Yes | Partial | DEFINED |
| `assessment_periods` | Yes | Partial | DEFINED |
| `indicators` | Yes | Partial | DEFINED |
| `assessments` | Yes | Partial | DEFINED |
| `assessment_scores` | Yes | Partial | DEFINED |
| `assessment_attendance` | Yes | Partial | DEFINED |
| `assessment_interviews` | Yes | Partial | DEFINED |
| `assessment_tests` | Yes | Partial | DEFINED |
| `assessment_files` | Yes | No fixture definition found | DEFINED |
| `promotion_details` | Yes | No fixture definition found | DEFINED |
| `assessment_reviews` | Yes | Partial | DEFINED |
| `assessment_histories` | Yes | Partial | DEFINED |
| `audit_logs` | Yes | Partial | DEFINED |
| `notifications` | Yes | Partial | DEFINED |

The selected COMPLETE DDL and manifest define a static reference for all 19
Core tables. The SQLite fixture remains partial and does not establish
production constraints for its 17 tables. It is not safe to promote fixture
definitions into MySQL migrations. Database parity and migration-chain
implementation remain **NOT VERIFIED**.

## Candidate and report consistency

- The older migration-derived candidate contains seven Laravel Support
  tables and six Question Bank tables; it is not the selected full-schema
  reference. The selected COMPLETE DDL and manifest cover those groups plus
  the 19 Core tables.
- The inventory now separates the migration baseline from the SQLite test
  fixture and does not treat the fixture as authoritative MySQL DDL.
- The reconciliation report's former source-unavailable statements are
  historical. Active migration parity and MySQL 8.4 compatibility remain
  **NOT VERIFIED**.
- The offline PowerShell parser comparison with synthetic parent definitions
  found no parsed Question Bank differences. Synthetic parents are only test
  inputs; that result is not validation of the real core schema or MySQL.
- Support-table shorthand such as Laravel `string()`, `morphs()`, and unnamed
  indexes uses framework-generated details. Those should be confirmed against
  generated SQL for the installed Laravel version before approval.

## PHP syntax check

Command run with the requested PHP executable:

```text
C:\laragon\bin\php\php-8.3.26-Win32-vs16-x64\php.exe -l <file>
```

**PASS:** all 13 migration PHP files, `tests/Support/CreatesAssessmentSchema.php`,
and `tests/Feature/InfrastructureMigrationsTest.php` passed `php -l`
(15 files total). This checks PHP syntax only; it does not run migration code
or connect to a database.

The PowerShell parser also passed its syntax parse and offline synthetic
checks. Unsupported `ALTER TABLE` input remains **NOT VERIFIED**; DML input is
reported as input-scope **FAIL**. No SQL was executed.

## Historical remaining work — shortest safe order before 2026-12-06

1. **Superseded source-recovery action:** the earlier report proposed locating
   the canonical Core schema source. The project has since selected the
   COMPLETE DDL reference; do not treat this historical action as open or
   request another source selection.
2. **For future migration-chain reconciliation,** compare migration
   definitions with the selected DDL and manifest: column types and
   attributes, keys, all 31 Core FK identities and ordered columns/actions,
   CHECKs, generated columns, engine, charset, collation, and timestamp
   precision. Resolve any implementation discrepancies, including the
   `assessments.assessment_period_id` relationship and the
   `assessment_attendance.sick` / `business_trip_days` placement.
3. **Prepare migration definitions only after separate authorization.** The
   selected DDL and manifest already define the schema reference; do not
   derive migration details from the SQLite fixture or application models.
4. **Prepare an isolated MySQL 8.4.3 disposable target.** Confirm its identity,
   isolation, synthetic-only contents, privileges, and recovery plan. Do not
   assume either existing testing database is disposable.
5. **After explicit authorization only, validate on that target.** Apply the
   approved schema/candidate in dependency order, inspect actual metadata
   against the approved source, then run MySQL-specific constraint and
   migration tests. Record exact server version, SQL mode, and CHECK
   enforcement. Keep the main database untouched.

The source-recovery step is superseded, and no new Core DDL candidate needs to
be produced. Migration-chain reconciliation and MySQL 8.4 runtime compatibility
remain unverified; runtime validation requires separate authorization.

## Current decision — updated 2026-12-06

The full-schema DDL source selection is complete. The final Laravel migration
chain, shared-environment migration history, and existing database parity
remain **NOT VERIFIED**. The project has not authorized activating migration
drafts, running migrations, or writing to a database. No MySQL 8.4 runtime
compatibility claim is made.

### Historical decision before the source selection

The earlier conclusion that the 19-table Core source was unavailable and a
complete Core candidate could not be produced described the preselection
state. It is superseded only for source availability/selection; it remains
valid that no live database parity or MySQL 8.4 migration execution was
verified.

## Files changed in this task

- Created this report.
- Updated `docs/DAY3_MIGRATION_SCHEMA_INVENTORY.md`,
  `docs/DAY3_DDL_RECONCILIATION_REPORT.md`,
  `docs/DAY3_DDL_RECONCILIATION_GUIDE.md`, and
  `docs/DAY3_DDL_CANDIDATE_MYSQL84.sql` to record the partial fixture and make
  clear that a project-owned source is acceptable; DBA participation is not a
  prerequisite.
- Updated `lazismu-backend/scripts/reconcile-mysql-ddl.ps1` messages so
  ownership/confirmation language refers to the project schema owner rather
  than requiring a DBA.
- No migration, application code, frontend, database, or connection
  configuration was changed.
