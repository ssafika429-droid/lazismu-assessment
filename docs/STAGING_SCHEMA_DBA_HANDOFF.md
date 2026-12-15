# Staging Schema DBA Handoff

## Purpose and current status

This document requests an approved, reproducible schema definition for a new,
isolated Lazismu staging database. It is not a schema, migration, or authorization
to change any database.

The Laravel baseline migration validates the presence of 19 core tables and
expects exactly 31 rows from `information_schema.key_column_usage`. That query
counts referencing key-column rows across the entire database schema at the
time the baseline runs; it is not restricted to the 19 core tables, and a
composite foreign key can contribute more than one row. The migration does not
create the core tables or verify each foreign key by name, columns, target, or
referential action. This branch has no core-schema creator. Do not construct the
missing DDL from Eloquent models or SQLite test fixtures.

## Schema required from the DBA/schema owner

Please provide the approved core schema for this application version:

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

For every table, the artifact must specify the complete column definitions,
primary and unique keys, indexes, foreign keys (including referenced columns and
`ON DELETE` / `ON UPDATE` actions), checks/enums, defaults, nullability, generated
columns, timestamp precision, engine, charset, and collation. Please provide the
authoritative list of core foreign-key constraints and their definitions, then
confirm how many `key_column_usage` rows they produce on the target MySQL version.
The baseline assumes the whole schema has exactly 31 such rows when it runs; any
other pre-existing table with foreign keys can affect that check. A count alone
is not sufficient to establish schema equivalence.

Also identify:

- The schema version/date and the application release or branch it targets.
- The authoritative source and approving owner.
- The MySQL server version and required SQL mode/feature support.
- Whether the delivered schema includes any application-migration tables listed
  below, to prevent duplicate creation.

## MySQL disposable validation target and access

The repository's MySQL test configurations are pinned to
`lazismu_assessment_testing` and `lazismu_question_bank_testing`. Their existence,
contents, and isolation from production have not been verified. Before either
suite runs, please confirm that each target is a disposable, non-production
database, may be modified by the named tests, and can be recreated or restored
without affecting other systems.

Please provision a dedicated test account scoped only to the approved disposable
database(s), and provide the DBA-approved privilege matrix required for schema
migrations and the test DML. Deliver connection credentials through the approved
secret-management channel; do not put them in this document, SQL artifacts, or
source control.

Identify any core or auxiliary tables owned or modified by another system.
For each, provide its owner, schema-change authority, and foreign-key or index
dependencies with Lazismu tables so migration ownership and the baseline
foreign-key metadata check can be reviewed before testing.

## Application migrations and dependency order

These are separate from the 19 core tables and are defined by Laravel migrations:

| Migration scope | Tables / changes | Dependency |
|---|---|---|
| Laravel auth support | `password_reset_tokens` | None of the Lazismu core tables. |
| Laravel cache | `cache`, `cache_locks` | None of the Lazismu core tables. |
| Laravel queue | `jobs`, `job_batches`, `failed_jobs` | None of the Lazismu core tables. |
| Lazismu baseline | Validates the 19 core tables and FK metadata count | Core schema must already exist. |
| Sanctum | `personal_access_tokens` | No physical FK to `users`; polymorphic tokenable index. |
| Attendance extension | Adds `assessment_attendance.business_trip_days` as unsigned integer, default `0`, after `sick` when absent | `assessment_attendance` and `sick` must exist. |
| Question Bank | `questions`, `question_versions`, `question_bank_configurations`, `question_bank_configuration_items`, `assessment_question_snapshots`, `assessment_answers` | Depends on core `users`, `assessment_types`, `indicators`, and `assessments`; Question Bank tables then depend on one another in migration timestamp order. |
| Question Bank constraint correction | Replaces recognized CHECK definitions | All six Question Bank tables and expected constraints must exist. |

The Laravel `migrations` ledger is framework-managed. There is no `sessions`
migration in this branch; if staging uses database-backed sessions, obtain an
approved session-table definition or choose a supported non-database store.

Question Bank migrations declare MySQL-specific requirements, including InnoDB,
`DATETIME(6)`, `utf8mb4_bin`, a virtual/generated column, composite foreign keys,
and enforced CHECK constraints. Their referenced core ID columns must be
compatible with the unsigned-big-integer foreign-key columns declared by those
migrations. Confirm support against the DBA's target MySQL version before staging.

## Artifact format and safety requirements

Please provide a versioned UTF-8 SQL artifact containing only reviewed schema DDL
for the approved core tables. Include a separate metadata note with provenance,
approval, schema version, and target MySQL version.

The artifact must not contain application records, seed data, credentials, database
users/grants, or secret values. Do not include application-migration tables unless
the DBA explicitly identifies them and coordinates ownership with the application
migrations.

## Staging validation checklist

- [ ] Confirm DBA approval, provenance, schema version, and target MySQL version.
- [ ] Confirm the artifact contains only schema DDL and no records or credentials.
- [ ] Confirm the 19 expected core table names exactly match the baseline.
- [ ] Review each column type, signedness, nullability, default, generated
      expression, and timestamp precision against the approved definition.
- [ ] Verify all primary/unique keys, indexes, CHECK constraints, and the named
      core foreign keys, including target columns and referential actions.
- [ ] Before the baseline runs, confirm the whole staging schema returns exactly
      31 referencing key-column rows; ensure unrelated pre-existing tables do
      not unexpectedly change this count.
- [ ] Confirm referenced keys and column types support the Question Bank
      foreign keys and composite references.
- [ ] Confirm InnoDB, charset/collation, generated-column support, and enforced
      CHECK behavior on the selected MySQL version.
- [ ] Provision and validate only on a newly created, isolated staging schema.
- [ ] Apply the approved core schema before the baseline validator; then apply
      application migrations in timestamp/dependency order.
- [ ] Confirm the baseline validator passes and independently verify each
      constraint; do not treat its FK count as proof of the exact FK set.
- [ ] Record migration status and a schema-only comparison for repeat provisioning.
- [ ] Take a staging snapshot before schema changes and document restore-based
      recovery; the core baseline is not reversible.

Never point this process at the production database. Do not use
`migrate:fresh`, `db:wipe`, or destructive rollback as a substitute for an
isolated staging schema.
