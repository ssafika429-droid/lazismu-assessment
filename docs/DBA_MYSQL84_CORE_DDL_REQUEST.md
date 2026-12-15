# Historical DBA Request — Lazismu Core DDL for MySQL 8.4

> **Status update — 2026-12-06:** the project has selected
> `DAY3_COMPLETE_DDL_CANDIDATE_MYSQL84.sql` as the full 32-table reference
> (SHA256 `E9BD9ADCEDC8DB718BA5ADF8AB6D942F84436B044B4B3B41D7DBE3E3E0000C7D`).
> `DAY3_CORE_DDL_CANDIDATE_MYSQL84.sql` remains the selected 19-table Core
> reference (SHA256
> `AA83CB9A7BF286764AFE91D9EEF16A8AAEC3BFA616459BA8FA586A242BE7C2B3`).
> This earlier request is retained as history and must not reopen schema
> selection. Any DBA response is supplementary review only; it does not
> authorize migration execution or establish an environment's migration state.

## Historical purpose and safety boundary

Please provide the DBA-approved, schema-only definition for the 19 Lazismu
core tables listed below, for the application release/branch identified by the
requestor. This request is for review and planning only. It does not authorize
access to, or changes on, any existing database.

Do not derive missing core definitions from Eloquent models, SQLite fixtures,
or the Laravel baseline migration. Do not include production records,
credentials, database users/grants, or secret values in the DDL artifact.

## 1. Core schema requested

Please provide a versioned UTF-8 SQL artifact containing only reviewed DDL for:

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

For each table and column, please include:

- Exact column name and order; data type, length, precision, scale, and
  signedness/`UNSIGNED`.
- Nullability, default expression/value, `AUTO_INCREMENT`, and any `ON UPDATE`
  behavior.
- Generated-column expression and whether it is `VIRTUAL` or `STORED`.
- Primary key; every unique and non-unique index, including name, type, and
  ordered column list.
- Every foreign key, including constraint name, ordered local and referenced
  columns, referenced table/key, and `ON DELETE` / `ON UPDATE` actions.
- Every `CHECK` expression and whether it is enforced; all `ENUM` values, if
  used.
- Table engine, character set, collation, and relevant column-level
  character-set/collation overrides.
- Timestamp/datetime precision and any relevant SQL mode or server feature
  assumptions.

Please also identify any table or constraint owned, modified, or shared by
another system, including its owner and schema-change authority.

## 2. Provenance and MySQL target

Along with the artifact, provide a metadata note identifying:

- Schema version/date, authoritative source, approving owner, and intended
  application release/branch.
- Exact target MySQL 8.4 server version (the project target is 8.4.3), required
  SQL mode, and any feature requirements.
- Whether the artifact is schema-only and whether it intentionally omits
  application-migration tables.
- The authoritative list of core foreign keys and the expected
  `information_schema.key_column_usage` row count on the target server.

The Laravel baseline checks for the 19 table names and expects an aggregate of
31 referencing key-column rows in the whole schema. It does not create core
tables or validate each FK's identity, columns, target, or actions. Composite
FKs may contribute multiple rows, and unrelated tables can affect the count;
the aggregate is not proof of schema equivalence.

Please return these deliverables:

1. `lazismu-core-schema.sql`: reviewed schema-only DDL for exactly the 19 core
   tables, preserving their approved definitions.
2. `lazismu-core-schema-metadata.md`: provenance, server version, SQL mode,
   table/column metadata requested above, CHECK enforcement, and ownership
   notes.
3. `lazismu-core-foreign-keys.csv` or an equivalent table: every named core FK
   with ordered local/referenced columns and actions, plus the resulting
   `key_column_usage` row count and the query scope used to obtain it.
4. Written answers to the compatibility questions in Section 3.

The SQL artifact must not contain row data, credentials, secret values,
database-user/grant statements, or unrelated schema objects. Do not send
passwords, credentials, or secrets in this document, in the DDL/metadata files,
or by ordinary email. If access details are needed for a separately approved
test, coordinate them through the organization's approved secret-management
channel.

## Read-only DDL capture options

The DBA/schema owner may use either method below only against an authorized
source and with an approved read-only process. Choose the method supported by
the owner's permissions and tools; this request does not assume any particular
privilege. Confirm the schema identity before capture. Do not put credentials
on the command line or in the output.

For table-by-table capture, run `SHOW CREATE TABLE` for each of the 19 names
listed in Section 1 and save the returned definitions, preserving the complete
output. Example for one table:

```sql
SHOW CREATE TABLE `approved_schema_name`.`roles`;
```

Repeat for each listed table. `SHOW CREATE TABLE` reads metadata; it does not
change the schema or return business rows.

Alternatively, an authorized DBA may use a MySQL 8.4 client `mysqldump`
schema-only export for exactly the listed tables:

```text
mysqldump --no-data --skip-lock-tables --skip-add-locks --set-gtid-purged=OFF approved_schema_name roles users divisions employees employee_status_histories assessment_types assessment_periods indicators assessments assessment_scores assessment_attendance assessment_interviews assessment_tests assessment_files promotion_details assessment_reviews assessment_histories audit_logs notifications > lazismu-core-schema.sql
```

Use the organization's approved client authentication mechanism separately;
never add a password value to this command. `--no-data` excludes table rows.
The output is a candidate capture that still needs provenance and owner
approval. If the source has triggers or other schema objects that affect these
tables, identify and return those separately rather than silently omitting
them or expanding the requested 19-table DDL.

## 3. Specific compatibility questions

The Question Bank migrations reference these core keys. Please confirm the
exact definitions and FK compatibility of:

| Core parent key | Repository consumer |
|---|---|
| `users.id` | Question creator/version creator and configuration creator |
| `assessment_types.id` | Question Bank configuration |
| `indicators.id` | Configuration items and questionnaire snapshots |
| `assessments.id` | Assessment questionnaire snapshots |

Please state the exact definition, nullability, index/key, and FK action for
`assessments.assessment_period_id` → `assessment_periods.id`. Also confirm
whether that column and FK are expected in both the assessment test schema and
the separate Question Bank test schema. A prior report described a difference
between those test schemas; its cause has not been established as intentional
architecture or schema drift.

## 4. Keep schema ownership separate

The repository describes three distinct groups. Please identify overlap with
DBA- or externally owned objects before any staging plan is approved.

### A. Externally managed core

The 19 tables in Section 1. Their definitions remain blocked pending the
approved DBA artifact.

### B. Question Bank — repository migration source

The six application-owned tables are:

1. `questions`
2. `question_versions`
3. `question_bank_configurations`
4. `question_bank_configuration_items`
5. `assessment_question_snapshots`
6. `assessment_answers`

Their candidate definitions come from the six `2026_11_19_00000*` create
migrations, not from DBA-approved core DDL. They use InnoDB, `DATETIME(6)`,
selected `utf8mb4_bin` columns, a virtual generated column, composite foreign
keys, and nine named `CHECK` constraints. The create migrations do not specify
an `ENFORCED` option. The `2026_11_22_000001_correct_question_bank_check_constraints.php`
migration checks `ENFORCED = YES` for the three CHECK constraints it handles.
Confirm actual enforcement and all effective metadata on the target MySQL
server; do not infer server state from source declarations.

The application's Question Bank candidate specification is
[`DAY3_DDL_MYSQL84_CANDIDATE.md`](./DAY3_DDL_MYSQL84_CANDIDATE.md). It is
source-derived, not approved core DDL and not a report of current database
metadata.

### C. Laravel/application support migrations

These are not part of the 19-table core or the six Question Bank tables:

- `password_reset_tokens`
- `cache`, `cache_locks`
- `jobs`, `job_batches`, `failed_jobs`
- `personal_access_tokens`
- Laravel's framework-managed `migrations` ledger
- `assessment_attendance.business_trip_days`, an application migration
  extension that requires the core `assessment_attendance.sick` column

The repository has no `sessions` table migration. Whether database-backed
sessions, cache, or queues are needed depends on runtime configuration and must
be confirmed separately. Please identify any support table already present or
owned externally to prevent duplicate creation.

## 5. Reconciliation checklist

Before any implementation is proposed, reconcile the approved DBA artifact
against the repository candidate and migration source:

- [ ] Provenance, approval, schema version, application release, and MySQL
      target are recorded.
- [ ] The core table names exactly match the 19 names in Section 1.
- [ ] Every column matches by name and order, type/length/precision/scale,
      signedness, nullability, default, auto-increment, and update behavior.
- [ ] Generated columns match by expression and storage mode.
- [ ] PKs, unique keys, indexes, ordered columns, and explicit names match.
- [ ] Each FK is compared individually by name, local/referenced columns and
      order, referenced key, `ON DELETE`, and `ON UPDATE`; do not compare only
      aggregate counts.
- [ ] Each `CHECK` expression and enforcement status, and each `ENUM` value,
      is recorded and compared.
- [ ] Engine, charset, collation, timestamp precision, and required SQL mode /
      server features are recorded.
- [ ] The four Question Bank parent keys above are compatible with migration
      column types and referenced-key requirements.
- [ ] `assessment_periods` and `assessments.assessment_period_id` definitions
      and expected presence in each test schema are explicitly resolved.
- [ ] Question Bank migration definitions are reconciled separately, including
      all six tables, all nine initial CHECKs, composite keys/FKs, and the
      three CHECKs targeted by the correction migration.
- [ ] Application support tables/extensions are checked for ownership and
      overlap before migration order is approved.
- [ ] The returned SQL contains exactly the 19 requested core table
      definitions, no business rows, credentials, grants, or unrelated tables.
- [ ] The metadata note identifies the source/owner, approval, schema version,
      application release, MySQL version, SQL mode, CHECK enforcement, and
      ownership boundaries.
- [ ] The named-FK return lists every FK and ordered column mapping; its
      `key_column_usage` count and schema/query scope are stated. The count is
      reconciled with the baseline's whole-schema expectation of 31 rows and
      is not accepted as a substitute for identity-level comparison.
- [ ] The requested deliverables are complete and internally consistent before
      the DDL is marked received/accepted.
- [ ] Any deviation is recorded as approved design, an application migration
      change requiring review, or unresolved schema drift; do not silently
      adjust the source specification.

## 6. Disposable MySQL validation prerequisites

The repository test configurations have previously been reported as targeting
`lazismu_assessment_testing` and `lazismu_question_bank_testing`. Their current
contents, ownership, disposability, and isolation have not been independently
verified for this request. A database name containing `testing` is not evidence
that it is safe to modify.

Before any test or migration that writes, please confirm in writing:

- Each test target is separate from production and all shared/staging systems,
  contains only disposable or approved synthetic data, and may be modified by
  the named test/migration.
- The owner and approved recreation/restore procedure, with a verified recovery
  point and no impact to other databases.
- The exact schema/database targets and a least-privilege account/privilege
  matrix for the approved operations.
- Credentials will be delivered only through the approved secret-management
  channel, never in this document, source control, or a DDL artifact.

Until these confirmations and explicit approval are available, do not run
MySQL tests, seeders, or migrations against either target.

## 7. Proposed order after DBA approval

This sequence is a plan, not authorization to execute:

1. Review the approved DDL, provenance, version, and ownership.
2. Compare all 19 core tables with the baseline migration's required names.
3. Confirm the core parent tables/keys are compatible with all six Question
   Bank tables.
4. Reconcile every FK, index, unique key, CHECK, generated column, and
   referential action against approved definitions and migration sources.
5. Confirm an explicitly approved disposable test target is isolated from
   production and shared environments.
6. Approve a backup, restore, and recovery plan for that disposable target.
7. After explicit authorization, validate the schema on the approved
   disposable MySQL 8.4 target.
8. Apply application migrations in dependency order only after duplicate and
   external ownership have been ruled out.
9. Compare the resulting schema metadata with the approved DDL and record
   differences.
10. Only then run specifically approved constraint, relationship, transaction,
    and concurrency tests; retain their evidence.

Never use `migrate:fresh`, `db:wipe`, destructive rollback, or production
databases as a shortcut for validation. No database operation is authorized by
this handoff.
