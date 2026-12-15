# DRAFT — NOT APPROVED

These 19 PHP files are isolated migration drafts derived from
`docs/DAY3_CORE_DDL_CANDIDATE_MYSQL84.sql`. They are deliberately outside
`database/migrations/`; Laravel must not treat them as active migrations.
Do not copy or move them into the active migration directory until the source
DDL, baseline history, and all open decisions below are approved.

No database, seeder, DML, PHPUnit, or Laravel migration was run to prepare these
files. Only PHP syntax linting is permitted for this draft.

## Proposed order and dependencies

| Order | Draft migration | Table | Depends on |
|---:|---|---|---|
| 1 | `2026_10_04_000001_create_roles_table.php` | `roles` | — |
| 2 | `2026_10_04_000002_create_divisions_table.php` | `divisions` | — |
| 3 | `2026_10_04_000003_create_assessment_types_table.php` | `assessment_types` | — |
| 4 | `2026_10_04_000004_create_assessment_periods_table.php` | `assessment_periods` | — |
| 5 | `2026_10_04_000005_create_users_table.php` | `users` | `roles`, `divisions` |
| 6 | `2026_10_04_000006_create_employees_table.php` | `employees` | `users`, `divisions` |
| 7 | `2026_10_04_000007_create_indicators_table.php` | `indicators` | `assessment_types`, `users` |
| 8 | `2026_10_04_000008_create_assessments_table.php` | `assessments` | `employees`, `assessment_types`, `assessment_periods`, `users` |
| 9 | `2026_10_04_000009_create_assessment_attendance_table.php` | `assessment_attendance` | `assessments` |
| 10 | `2026_10_04_000010_create_assessment_files_table.php` | `assessment_files` | `assessments`, `users` |
| 11 | `2026_10_04_000011_create_assessment_histories_table.php` | `assessment_histories` | `assessments`, `users` |
| 12 | `2026_10_04_000012_create_assessment_interviews_table.php` | `assessment_interviews` | `assessments` |
| 13 | `2026_10_04_000013_create_assessment_reviews_table.php` | `assessment_reviews` | `assessments`, `users` |
| 14 | `2026_10_04_000014_create_assessment_scores_table.php` | `assessment_scores` | `assessments`, `indicators`, `users` |
| 15 | `2026_10_04_000015_create_assessment_tests_table.php` | `assessment_tests` | `assessments` |
| 16 | `2026_10_04_000016_create_employee_status_histories_table.php` | `employee_status_histories` | `employees`, `assessments`, `users` |
| 17 | `2026_10_04_000017_create_promotion_details_table.php` | `promotion_details` | `assessments`, `divisions` |
| 18 | `2026_10_04_000018_create_audit_logs_table.php` | `audit_logs` | `users` |
| 19 | `2026_10_04_000019_create_notifications_table.php` | `notifications` | `users`, `assessments` |

This order follows the FK dependencies in the candidate. The filenames are
proposed to sort before the existing baseline migration, subject to approval
and confirmation of all shared-environment migration history.

## Schema details retained from the candidate

- Each table declares InnoDB, `utf8mb4`, and `utf8mb4_unicode_ci`, as in the
  candidate.
- The `id` primary keys are unsigned BIGINT auto-incrementing keys.
- Explicit FK names, local/parent columns, delete actions, and the two explicit
  `ON UPDATE CASCADE` cases (`users`, `employees`) are retained. Other update
  actions are omitted as in the DDL and therefore use MySQL's default.
- Candidate nullable/default declarations, timestamps, unique keys, indexes,
  enums, and all nine core CHECK expressions are included.
- There are no generated columns among these 19 core tables.
- `assessment_scores` is represented at its final candidate state: four
  snapshot values are NOT NULL and its final CHECK is present. The source
  `ALTER TABLE` is not replayed separately.

## Differences / approvals still required

1. **Source approval:** The core DDL source and this candidate have not been
   approved as canonical. Do not activate these drafts.
2. **Baseline history:** The existing baseline may have run in a shared
   environment. Do not edit it or install these backdated migrations until
   deployment history is confirmed.
3. **`business_trip_days`:** This draft includes the column because it is in
   the candidate, while the existing `2026_10_05_130000` migration also adds it
   when absent. On a fresh chain that migration should no-op, but its current
   guard checks only presence, not the exact definition. Decide whether to
   retain this draft column or leave it to the existing alteration migration;
   do not change the old migration in this draft.
4. **MySQL-only CHECK DDL:** The nine CHECK constraints use `DB::statement`
   after `Schema::create`. MySQL DDL may leave a table behind if adding a
   CHECK fails; the real migration lifecycle has not been tested.
5. **Compatibility:** Laravel schema grammar output, MySQL 8.4 enforcement,
   timestamp precision/default behavior, and server defaults have not been
   tested against an approved target.
6. **Rollback:** Every draft `down()` intentionally throws to avoid accidental
   data loss. Approve a recovery policy before promotion.
7. **Approval metadata:** Schema owner, schema version, approval date, and
   final source/candidate SHA256 must be recorded before promotion.

## Promotion gate

Promote only after both approval decisions in
`docs/DAY3_MIGRATION_APPROVAL_CHECKLIST.md` are **DISETUJUI**, the baseline
history route is decided, and a separate disposable MySQL 8.4 validation plan
is authorized. PHP lint is not evidence that the MySQL schema is compatible.
