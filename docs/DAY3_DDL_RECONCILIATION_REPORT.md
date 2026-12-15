# Day 3 — Migration DDL Reconciliation Report

> **Current reference update — 2026-12-06:** the project selected
> `docs/DAY3_COMPLETE_DDL_CANDIDATE_MYSQL84.sql` as its full 32-table schema
> reference (19 Core, 7 Laravel Support, 6 Question Bank), SHA256
> `E9BD9ADCEDC8DB718BA5ADF8AB6D942F84436B044B4B3B41D7DBE3E3E0000C7D`.
> The CORE DDL remains the 19-table Core-only reference. This report's earlier
> claims that the source was unavailable are historical. The new decision does
> not establish live database parity or migration history and authorizes no
> migration.

## Scope and safety

This report compares checked-in Laravel migration declarations with the
source-derived candidate
[`DAY3_DDL_CANDIDATE_MYSQL84.sql`](DAY3_DDL_CANDIDATE_MYSQL84.sql) and the
focused Question Bank candidate at
`lazismu-backend/database/sql/DDL_QUESTION_BANK_MYSQL84.sql`.

No `.env` or credentials were read. No database was accessed or changed. No
SQL was executed, and no migration, seeder, application test suite, or
deployment was run. Synthetic DDL was used only as parser input.

## Status summary

| Area | Status | Evidence |
|---|---|---|
| Migration inventory | PASS | 13 migration files classified in `DAY3_MIGRATION_SCHEMA_INVENTORY.md`: 4 support-table creation migrations (7 tables), 6 Question Bank table-creation migrations (6 tables), 1 baseline validator, 1 core-column alteration, and 1 CHECK correction. |
| Migration-derived candidate object inventory | PASS | The focused support/Question Bank candidate contains 13 `CREATE TABLE` statements, 13 primary keys, 13 non-primary unique keys, 20 ordinary indexes, 13 FKs, 9 CHECKs, and 1 generated column; it is not the selected full-schema DDL. |
| Question Bank DDL | PASS | Six migration-defined tables are in dependency order. A file-only parser comparison against the existing Question Bank SQL candidate, with synthetic parent-table declarations, reported no FAIL differences. This is text-level evidence, not a MySQL execution. |
| Core-like test fixture | WARNING | `tests/Support/CreatesAssessmentSchema.php` defines 17 simplified core-like tables for SQLite; `assessment_files` and `promotion_details` are absent, and no FKs are declared in that fixture section. It is not complete MySQL DDL. |
| Support-table DDL | WARNING | The seven support tables are translated from migration methods. Default string lengths and inferred Laravel index names are framework-generated rather than explicitly named in PHP; confirm against generated DDL for the installed Laravel version. |
| Core schema, 19 tables | NOT VERIFIED against active migrations | The selected DDL and manifest define the project reference, but active Laravel migrations still do not create or validate all Core columns and constraints. Live database parity is also unverified. |
| `assessment_attendance.business_trip_days` | PASS against selected DDL; WARNING for migration-chain validation | The full-schema manifest declares the final column definition. The existing migration adds it only if absent and does not reject a pre-existing column with a different definition; the migration chain must reconcile this before implementation. |
| Parser capability | PASS | PowerShell syntax check and synthetic file tests passed for type, unsigned, nullability, default, generated storage, primary/unique/index, FK actions, CHECK changes, unsupported ALTER, and DML scope detection. |
| PHP migration/fixture syntax | PASS | Requested Laragon PHP 8.3.26 `php -l` passed all 13 migration files plus the SQLite schema fixture and its infrastructure test (15 files). |
| MySQL 8.4 / live schema | NOT VERIFIED | No MySQL server or database was used. |
| Database safety | PASS | No DB connections or database writes were made; candidate SQL was not executed. |

### Migration file count

The inventory contains **13 distinct files**:

- 3 Laravel framework support-table migrations (auth reset, cache, jobs).
- 1 migration for `personal_access_tokens`.
- 1 baseline validator for 19 externally managed core tables.
- 1 conditional `assessment_attendance` column migration.
- 6 Question Bank table-creation migrations.
- 1 Question Bank CHECK-correction migration.

## Findings and potential discrepancies

1. **The 19 core tables remain undefined by the repository migrations.**
   `2026_10_05_000000_baseline_lazismu_schema.php` checks the 19 names and
   requires 31 FK rows in the selected schema. An aggregate count cannot
   establish which FK constraints exist or whether their columns, order,
   referenced keys, and actions are correct. Do not treat the baseline as a
   table-creation migration or complete schema-drift check.
2. **Question Bank requires four Core parent tables.** The migrations
   reference `users(id)`, `assessment_types(id)`, `indicators(id)`, and
   `assessments(id)`. Their type, unsigned status, primary/unique keys, engine,
   and collation must be reconciled against the selected Core DDL/manifest.
   This static comparison does not prove that any environment matches them.
3. **The attendance extension depends on missing core detail.** The migration
   requires a `sick` column for the `AFTER` placement. If `business_trip_days`
   already exists with a different type/default, the current `hasColumn`
   guard returns without correcting or rejecting it.
4. **CHECK correction is conditional, not a fourth set of constraints.**
   The six Question Bank create migrations already declare nine target CHECKs.
   The correction migration validates three named checks against either
   known weaker or target expressions and validates historical rows; it only
   alters recognized weaker forms. Its rollback restores weaker forms. The
   SQL candidate represents target definitions and does not encode the
   migration's runtime preflight or rollback behavior.
5. **Support-table generated names/defaults need framework confirmation.**
   Calls such as `string()`, `morphs()`, and unnamed `index()`/`unique()`
   rely on Laravel schema-builder defaults. The candidate uses conventional
   255-character strings and generated index names, but PHP lint and actual
   framework-to-MySQL SQL generation were unavailable in this environment.
6. **Server defaults are deliberately not invented.** Table-level charset,
   collation, and engine are omitted where migrations do not declare them.
   Effective defaults, SQL mode, and actual CHECK enforcement remain unknown
   without an approved MySQL 8.4 validation target.

No source-derived mismatch was confirmed for the six Question Bank table
definitions in the file comparison. This result is limited to the supported
DDL declarations and does not prove SQL validity on MySQL 8.4.

## Additional source trace

The repository contains only two `.sql` files: the combined candidate and the
focused Question Bank candidate. The historical project file
`lazismu-backend/lazismu_assessment_revised.sql`, cited by older reports, is
absent from the working tree, tracked `HEAD`, and Git object paths searched in
the available refs. The older reports therefore establish that this file was
previously discussed, not that its DDL is currently available for comparison.
The commit history includes `aac08d8` (`Add workspace source without SQL data
export`), which added migration/source files but did not include that SQL
artifact.

The SQLite feature fixture is additional source evidence, but it is not a
replacement for the missing canonical project DDL. Its definitions omit
two baseline core tables and do not specify production MySQL foreign keys,
engine, charset, or collation.

## Parser evaluation

The existing
[`reconcile-mysql-ddl.ps1`](../lazismu-backend/scripts/reconcile-mysql-ddl.ps1)
compares parsed declaration text and reports differences object-by-object.
Synthetic tests exercised types/precision, unsigned, nullability, defaults,
generated expression/storage, primary keys, unique keys, ordinary indexes,
foreign keys and their actions, and CHECK expressions.

One blocking parser gap was found and fixed: `Parse-TableOptions` rejected an
empty options string, so valid migration-derived `CREATE TABLE` statements
without an explicit engine/charset/collation could not be parsed. The
`Options` parameter now accepts an empty string. Omitted table options remain
“not declared”; the parser does not infer a live server default.

Unsupported separate `ALTER TABLE` statements remain **NOT VERIFIED**; DML,
destructive statements, and user/grant statements are reported as input-scope
**FAIL** and are never executed. The parser is not a full MySQL grammar and
does not validate a live schema.

## Validation actually run

- `PowerShell` AST syntax parse of `reconcile-mysql-ddl.ps1`: **PASS**.
- PHP 8.3.26 syntax check for 13 migration files plus the core SQLite schema
  fixture and its infrastructure migration test (15 files): **PASS**.
- Candidate text inventory: **PASS**, 13 tables / 13 PK / 13 unique /
  20 ordinary indexes / 13 FK / 9 CHECK / 1 generated column.
- Parser comparison of the six Question Bank tables with synthetic external
  parent definitions: **PASS**, no parsed definition differences.
- Synthetic mismatch fixture: **PASS**, differences were reported for type,
  unsigned, nullability, default, generated storage, PK, unique/index, FK
  actions, and CHECK expression.
- Unsupported `ALTER TABLE` fixture -> **NOT VERIFIED**: **PASS**.
- DML-containing fixture -> input-scope **FAIL**: **PASS**.
- MySQL, migration, seeder, and application tests: **NOT RUN**, by design.

## Next steps required

1. Use the already-selected COMPLETE DDL and manifest as the schema reference.
   Do not recover or select another DDL source as a prerequisite.
2. For a future migration-chain plan, map active migration declarations to
   the 32-table manifest. Core table-creation migrations are not present in
   the active migration inventory; this is a migration-implementation gap,
   not a missing DDL reference.
3. Keep the existing technical cautions: compare framework-generated support
   definitions and the conditional `business_trip_days` migration against the
   selected manifest without assuming live database parity.
4. Keep the final migration chain, shared-environment migration history, and
   existing database parity **NOT VERIFIED** until evidence is supplied.
5. Any future runtime validation requires separate explicit authorization for
   a named disposable MySQL 8.4 target. This report grants no permission to
   activate drafts, run migrations, or write a database.

**Current decision — updated 2026-12-06:** source selection is complete, but
the final Laravel migration chain, shared-environment migration history,
existing database parity, and actual MySQL 8.4 migration compatibility remain
**NOT VERIFIED**. The previous conclusion that Core DDL was unavailable is
historical and superseded; no deployment-readiness claim is made.

### Historical decision before source selection

The earlier report treated the Core DDL source as unavailable. That conclusion
predated selection of `DAY3_COMPLETE_DDL_CANDIDATE_MYSQL84.sql`; its statements
about unverified active migrations and live MySQL behavior remain valid.
