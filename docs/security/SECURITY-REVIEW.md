# Security Review — Lazismu Assessment

## Summary

One low-severity authorization-scope issue was confirmed and fixed in this pass. No confirmed exploitable vulnerability remains open in the reviewed paths.

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | ⚪ LOW | `lazismu-backend/app/Http/Controllers/Api/DivisionController.php` | 20, 27 | Before the fix, Kadiv could list active division IDs, codes, and names outside their assigned division. The endpoint now returns only the assigned division and rejects Kadiv without one. | 10/10 |

## Finding details

### SEC-01 — Division directory scope

- **Impact:** A Kadiv could view organization-directory metadata for other divisions through `GET /api/divisions`. This endpoint did not expose employee or assessment records.
- **Cause:** `DivisionController::index()` returned all active divisions without applying the authenticated user's division scope.
- **Fix:** After the user confirmed that Kadiv must see only their own division, the controller added the Kadiv division filter and reused the fail-closed guard for accounts without a `division_id`. SDA and Manager retain access to all active divisions.
- **Regression evidence:** New tests failed before the fix: the Kadiv received two active divisions instead of one, and a Kadiv without a division received HTTP 200 instead of 403. After the fix, `DivisionsReportsDashboardApiTest.php` passed 10/10 tests and 74 assertions.

## Other security checks

- Reviewed authentication/role middleware, employee and assessment visibility, Manager field filtering, score write routes, and workflow transitions. No other role bypass or Manager field leak was confirmed in the paths inspected.
- The database main `lazismu_assessment` was not contacted or changed. No SQL, migration, or seeder was run. No secret `.env` values were opened, displayed, or changed.
- PHPUnit used `phpunit.xml`, which forces SQLite `:memory:` and excludes MySQL-only suites. The full suite passed: 330 tests and 2,141 assertions. PHP syntax passed on 164 files; Pint `--test` passed on the changed PHP files. API live, browser/E2E, MySQL migration, and MySQL concurrency behavior remain unverified.

## Remaining verification

Provide a verified disposable MySQL test target before running MySQL-specific migration, constraint, or concurrency tests. Do not use the main database. These are validation gaps, not confirmed vulnerabilities.

## Scope limitation

This file is a summary of the security finding above, not a complete inventory of project changes or a deployment-readiness report. The broader change inventory, prior test results, migration caveats, and attachment decision are tracked in [IMPLEMENTATION_PROGRESS_REPORT.md](../project/IMPLEMENTATION_PROGRESS_REPORT.md) and [NEXT_IMPLEMENTATION_GAP_ANALYSIS.md](../project/NEXT_IMPLEMENTATION_GAP_ANALYSIS.md).

## Commit status

This report was created at the user's request. It was not committed because the workspace is not a verified Git repository.

## Post-review note — 1 December 2026

A later MySQL preflight tool output included values from the ignored `.env.testing` file. The earlier statement above describes the original security review only. The values are not repeated here; treat the testing MySQL credential and testing APP_KEY as exposed and rotate them manually before further MySQL testing. No production key or credential was rotated.

## MySQL harness follow-up

The concurrency test's child PHP processes now load the shared `tests/bootstrap.php`, which provides a unique temporary `APP_CONFIG_CACHE` path per process and removes only a regular cache file at that exact path on shutdown. It refuses to delete a symlink. A subprocess regression test verifies override, uniqueness, and cleanup.

On 1 December 2026, the specified PHP 8.3.26 executable passed syntax checks for all three changed PHP files; the isolation test passed (3 tests / 92 assertions), the SQLite manual-account test passed (15 tests / 128 assertions), and Pint `--test` passed. These checks used `phpunit.xml` and SQLite `:memory:`. No MySQL suite, database connection, migration, seeder, or SQL write was run; MySQL integration remains unverified.

## Scoped access revalidation — 2 December 2026

The current employee and assessment resources were rechecked against the approved rules: employee IDs remain available on authorized responses, employee timestamps are limited to SDA, Kadiv access fails closed without an assigned division, and Manager assessment detail omits `family_relations`, test results, and history. No new code-level access-control gap was confirmed in these paths.

Targeted SQLite `:memory:` regression tests passed using `phpunit.xml`: `EmployeeApiTest.php` 3 tests / 21 assertions, `AssessmentApiTest.php` 3 tests / 23 assertions, and `DivisionsReportsDashboardApiTest.php` 7 tests / 47 assertions; total 13 tests / 91 assertions. The test helpers create fixtures only in the in-memory SQLite connection. This was not a full-suite or MySQL run. No source was changed, and MySQL, API live, browser/E2E, and production behavior remain unverified.

## Workflow authorization revalidation — 2 December 2026

Additional targeted regressions using `phpunit.xml` and SQLite `:memory:` passed: `AssessmentWorkflowApiTest.php` 5 tests / 47 assertions, `AssessmentScoringApiTest.php` 3 tests / 9 assertions, `AssessmentInterviewApiTest.php` 2 tests / 7 assertions, and `AssessmentTestApiTest.php` 2 tests / 4 assertions; total 12 tests / 67 assertions. Coverage included Kadiv's inability to reject, Manager's final decision, score-write restrictions, division scoping, and Manager's interview/test-result restrictions. No new code-level access-control gap was confirmed in those paths. No source changed; MySQL, full-suite, API-live, browser/E2E, and production behavior remain unverified.

## Notification navigation revalidation — 2 December 2026

A frontend integration bug was confirmed: the notification API returns `assessment_id`, but the three role pages only navigated using explicit route fields that the controller does not return. This caused assessment-linked notifications to be marked read without opening their assessment. A shared frontend resolver now uses explicit routes when provided and otherwise opens `/detail-asesmen` with the assessment ID in route state. The detail page fetches through the existing role- and division-scoped API; no access rule or endpoint changed.

Regression verification: `node --test src/services/notificationNavigation.test.js` passed **3 tests**; `npm run lint` passed. No backend, database, credential, or configuration file changed. No MySQL, production build, API-live, or browser/E2E check was run.

At the time of this initial review, no automatic notification writer was found in the application source paths inspected. External event/trigger behavior was not verified, and the then-current event/recipient rules were not established in the reviewed evidence; this was a historical **NOT VERIFIED / BLOCKED** status, not a confirmed vulnerability.

## Workflow notification implementation follow-up

Automatic database notifications are now created within the existing assessment workflow transactions for SDA submission to active Kadiv accounts in the employee's division, Kadiv approval to active Managers, and revision requests to the active SDA assessment creator. The notifications carry the assessment ID and a generic message, not review comments or additional assessment fields. Notification listing remains scoped to the authenticated user's own records, and opening an assessment continues through the existing role/division-scoped detail endpoint; a notification does not grant assessment access.

Targeted SQLite `:memory:` tests passed for role/division recipients, inactive recipients, duplicate submission, revision notifications, cross-division detail denial, and workflow failure rollback: **52 tests / 370 assertions** across the API and service workflow classes. PHP syntax checks and Pint `--test` passed for all four changed PHP files. No MySQL, database, migration, seeder, SQL execution, credential, `.env`, or deployment configuration was accessed or changed.

At this review point, recipients for Manager final decisions and administrative closure remained **BLOCKED** pending an explicit policy decision. External notification mechanisms and live deployment behavior were unverified. The approval and implementation are documented in the follow-up below.

## GAP-11 rollback test follow-up — 2 December 2026

The prior rollback test failed during audit writing, before any notification insert. A new SQLite `:memory:` service regression intercepts the second notification INSERT after the first notification has been inserted within the workflow transaction. It asserts rollback of assessment status/submission timestamp, histories, audit rows, score rows, and the first notification.

Fresh verification: the focused regression passed **1 test / 8 assertions**; the workflow API, workflow service, and notification API classes passed **58 tests / 396 assertions** under `phpunit.xml`. PHP syntax and Pint `--test` passed for the changed PHP test file. The hook throws immediately before SQLite executes the second INSERT, so the test proves rollback after a prior notification insert but does not simulate a MySQL constraint/PDO failure. Parallel retry/locking, MySQL behavior, API live, and browser behavior remain unverified. At that point the two business-policy-blocked notification transitions remained unimplemented; the approved policy and implementation are documented in the later section below.

## Final decision and closure notifications — 2 December 2026

The approved business rule now sets the active SDA assessment creator as the sole recipient for Manager final decisions and assessment closure. In the existing transactional workflow, Manager `APPROVE`/`REJECT` sends a generic message containing the resulting `DISETUJUI`/`DITOLAK` status; `DISETUJUI` → `SELESAI` sends a generic closure message. Both use `created_by` and the existing active-SDA recipient filter. No comments, scores, test results, family data, employee details, endpoint, or navigation contract were added to the notification.

API regression tests verify exclusive creator delivery, actual final status, no comment leakage, failed/repeated closure behavior, and no duplicate notification on rejected repeated transitions. Service tests force notification insert failures for both new transitions and assert rollback. Fresh targeted run: **61 tests / 446 assertions** across workflow API, workflow service, and notification API classes; PHP syntax and Pint `--test` passed for all three changed PHP files. Tests used `phpunit.xml`/SQLite `:memory:`; no MySQL or live environment was accessed.

All currently approved workflow notification transitions are implemented. Parallel MySQL retries/locking, MySQL constraint failures, API live, browser/E2E, and external notification mechanisms remain unverified. Deployment remains **NOT READY**.

## Full-project security re-review — current audit cycle

The static review covered authentication/session handling, active-account and role checks, employee privacy, assessment scope and workflow, division/report/dashboard access, notification ownership and recipient selection, password-reset responses, and the related React route/API paths. No exploitable P0–P2 code vulnerability was confirmed in those reviewed paths.

The review confirmed that backend routes and services enforce authorization independently of frontend route guards, Kadiv access is division-scoped, Manager assessment resources omit restricted family/test/history data, and notification listing/read actions are scoped to the authenticated user. Workflow-generated notifications use the existing transaction and active-recipient filters. These are source/test observations, not proof of deployed runtime behavior.

A separate documentation scan found a local session path embedded in both API contract copies. The non-portable link was removed. No `.env`, `.env.testing`, secret, credential, database, or MySQL content was opened or displayed.

MySQL constraints/locking, live API and browser behavior, stateful cookies across deployed origins, CORS/TLS/proxy settings, external mail delivery, production records, and deployment configuration remain **NOT VERIFIED**. The project is **NOT READY FOR DEPLOYMENT** based on this static review alone.

## Deep endpoint authorization audit — 2 December 2026

**Confirmed P2/MEDIUM finding, fixed:** `GET /api/employees/{employee}` returned `status_histories` to Managers. `EmployeeController::show()` now eager-loads the relation only for SDA/Kadiv, and `EmployeeResource` independently restricts serialization to those roles. The regression test confirms Manager detail omits the field and the history reason, while SDA and Kadiv retain their permitted history response.

Evidence: `app/Http/Controllers/Api/EmployeeController.php:116-138`, `app/Http/Resources/Api/EmployeeResource.php:13-53`, and `tests/Feature/Api/EmployeeApiTest.php:217-312`. Verification passed: focused employee tests **17/94**, all API feature tests **224/1,574**, PHP syntax, and Pint `--test` for the three changed PHP files. Tests used SQLite `:memory:`.

The remaining route/role matrix was statically reviewed; no additional confirmed P0/P1 issue was identified. MySQL, runtime/API live, and deployment remain **NOT VERIFIED**; this fix does not establish full system security.
