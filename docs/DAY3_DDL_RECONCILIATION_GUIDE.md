# Day 3 — Offline MySQL DDL Reconciliation

## What the tool does

[`reconcile-mysql-ddl.ps1`](../lazismu-backend/scripts/reconcile-mysql-ddl.ps1)
compares an authoritative project schema SQL file with the repository's
Question Bank candidate file. The source may come from the team or its
designated schema owner; DBA review is optional unless the project requires
it. The script reads text files only. It does not connect to MySQL, execute
SQL, load `.env`, or modify either input file.

The official file is expected to contain the approved definitions for the
project's 19 core tables. The
Question Bank file contains six separately migration-owned tables. Therefore,
the tool does **not** expect those six table definitions to appear in the core
DDL. It inventories them, checks that their external parent tables and keys
exist in the official file, and compares full definitions only when table
names overlap.

## Run it

From the backend directory, provide the official DDL path:

```powershell
powershell -NoProfile -File .\scripts\reconcile-mysql-ddl.ps1 `
  -OfficialDdlPath 'C:\schema-review\lazismu-core-schema.sql'
```

The script accepts `.sql` inputs only and refuses filenames that look like
environment or credential files, and it refuses the same path for both inputs.
It does not search for or load `.env`.

By default, the candidate path is:

```text
database\sql\DDL_QUESTION_BANK_MYSQL84.sql
```

To supply a different candidate file:

```powershell
powershell -NoProfile -File .\scripts\reconcile-mysql-ddl.ps1 `
  -OfficialDdlPath 'C:\schema-review\lazismu-core-schema.sql' `
  -CandidateDdlPath 'C:\schema-review\question-bank-candidate.sql'
```

For machine-readable output, use `-OutputFormat Json`. The report is written
to standard output; the script has no report-file output option and never
rewrites inputs.

## Report statuses

- **PASS** — the parser recognized a declaration and the compared text-level
  properties match, or a required parent type/key check passed.
- **FAIL** — a parsed definition differs, a required parent table/column/key is
  missing, or the candidate inventory does not contain the expected Question
  Bank objects.
- **WARNING** — the core and Question Bank files have separate table ownership,
  so their non-overlapping table definitions are not directly comparable.
- **NOT VERIFIED** — the parser cannot interpret a construct, a required clause
  is omitted, or the answer depends on live MySQL metadata/server behavior.

The script prints each difference with its table/object and candidate/official
values. It does not reduce a comparison to aggregate object counts.
`CREATE TABLE` statements without trailing table options are accepted; omitted
engine, charset, and collation declarations are recorded as “not declared,”
not inferred from a live server.

## What is compared

When a table name is present in both files, the parser compares:

- Column names and presence.
- Parsed type/precision text, `UNSIGNED`, nullability declaration, default,
  auto-increment, generated expression/storage, explicit charset/collation,
  and column `ON UPDATE`.
- Primary, unique, and ordinary index names, ordered columns, and parsed tail
  attributes.
- Foreign-key names, ordered local and referenced columns, target table,
  `ON DELETE`, and `ON UPDATE`.
- Named CHECK expressions and explicit enforcement clauses.
- Explicit table engine, charset, and collation declarations.

For each Question Bank FK to a table outside the six-table candidate, the tool
checks that the official DDL contains the referenced parent table and column,
that the parsed parent/local declared types and signedness match, and that a
matching ordered primary or unique key is declared for the referenced parent
columns. It applies the same type/key checks to composite FKs between the six
candidate tables. It reports a matching non-unique index as a WARNING requiring
confirmation from the project schema owner, not as a verified reference key.

The candidate inventory check expects six Question Bank tables, 13 named FKs,
six primary keys, 11 unique keys, 14 ordinary indexes, and nine named CHECKs,
based on the current migration sources. CHECK enforcement remains **NOT
VERIFIED** from files alone. The three checks handled by the correction
migration are `ck_qv_response_scale`, `ck_aqs_snapshot_shape`, and
`ck_aa_shape`; their corrected target expressions are present in the candidate
DDL.

The script does not read PHP migrations. It validates candidate object names
and counts against a migration-derived inventory, but it does not independently
prove that every candidate column/expression matches the PHP source. Candidate
Question Bank tables not included in the official core artifact are reported as
expected separate ownership and **NOT VERIFIED** for cross-file definition
comparison. Their parsed FK actions are shown, but effective server actions
remain unverified.

## Limits — do not treat PASS as a live-schema certification

This is a bounded text parser, not a MySQL grammar implementation. It handles
ordinary `CREATE TABLE` definitions with inline columns and constraints,
including nested expressions and quoted commas. A parser coverage note is
reported as **NOT VERIFIED** when it finds MySQL versioned comments,
separate `ALTER TABLE`/`CREATE INDEX` statements, unsupported index forms, or
unrecognized table elements. Session/setup and other non-table statements are
not interpreted. The presence of DML, destructive statements, or user/grant
statements is reported as **FAIL** for input scope; none are executed.

It cannot establish:

- Whether either file matches a database currently running MySQL.
- Effective database/table charset or collation when not declared in the
  DDL, actual SQL mode, CHECK enforcement in `information_schema`, server
  version, or `lower_case_table_names`.
- Whether a supplied artifact is approved, complete, or from the intended
  project schema owner.
- The `assessment_periods` / `assessments.assessment_period_id` relationship;
  that core design question must be answered by the project schema owner.
- Data validity, orphan rows, migration safety, test-target isolation, or
  whether a test database is disposable.

DDL expression normalization is intentionally conservative. Different
spellings of equivalent SQL may be reported as a difference; a matching text
declaration is not proof of equivalent behavior under every MySQL version or
SQL mode. If an item is not parsed or depends on server behavior, it must stay
**NOT VERIFIED** until reviewed against approved metadata or a permitted
disposable MySQL target.

## Safety and execution order

1. Obtain the approved, schema-only DDL and metadata from the team's
   authoritative source; involve a DBA if the project designates one.
2. Verify locally that the input path refers to the intended artifact.
3. Run this offline script and review every FAIL, WARNING, and NOT VERIFIED
   item with the project/application schema owner.
4. Resolve parent-key, FK, index, CHECK, charset/collation, and
   `assessment_period_id` questions.
5. Separately obtain explicit approval for a disposable, isolated MySQL 8.4
   target and an approved backup/restore plan before any database operation.

Do not pass credentials or `.env` files to this script. Do not treat the
presence of “testing” in a database name as proof of disposability. The tool
does not authorize or perform migrations, imports, or tests.
