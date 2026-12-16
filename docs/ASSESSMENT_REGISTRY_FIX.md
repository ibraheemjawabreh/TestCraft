# Assessment Studio Question Registry lifecycle fix

Investigated on 2026-12-10 on `codex/testcraft-assessment-studio`. Implementation and destructive regression scenarios use isolated synthetic PostgreSQL data. Following the owner's explicit approval in this conversation, the tested migration was applied to hosted TestCraft, Module 05's incorrect publication was withdrawn, and Module 04 was published without a duplicate override. No hosted student attempts or progress were created or edited.

## Confirmed hosted records and root cause

| Record | Module 04 | Module 05 |
| --- | --- | --- |
| Module UUID | `1b49e873-1a31-499a-81f1-9133f58710d4` | `ec294b4a-9128-4563-bd7d-e81765211b3c` |
| Slug | `compatibility-accessibility-responsive-testing` | `performance-reliability-web-diagnostics` |
| Assessment UUID | `24fba69e-e3d7-46d4-b15c-c2e97ad8526a` | `e6646b49-54df-435c-84c7-d4a6f0b43176` |
| Saved draft revision / tasks | 6 / 5 | 10 / 0 |
| Published version before the fix | None | 1, containing five tasks |
| Submitted attempts | 0 | 0 |

The conflicting snapshot is the row in `assessment_versions` with primary key `(assessment_id = e6646b49-54df-435c-84c7-d4a6f0b43176, version = 1)`. Its task IDs are embedded in `sheet.tasks`, rather than stored as separate question rows:

| Module 04 candidate task UUID | Module 05 version 1 matching task UUID |
| --- | --- |
| `651ba1ea-32d1-45f5-b604-c1c84f83236c` | `a9d52ebb-d7e9-4dfe-a2f6-61b13cf73026` |
| `5c1bbaee-9934-4fb1-8833-b161d1d30020` | `6be80842-a7e2-4cfc-971b-c1375b12da62` |
| `409a70e7-2340-4e4d-9471-9ea61809c176` | `09dfad69-dd95-4bbd-b988-e39f31a7df0a` |
| `824ebf25-6afc-4aea-9878-21d360e9c28d` | `3bb496eb-348a-433e-a816-7914003dc28c` |
| `792dd128-0f6b-48eb-bd53-c0fd8a9ed927` | `809762ab-bbf6-4f8f-b06d-705028f843d1` |

All five match by exact English or Arabic prompt. The hosted bodies of `assessment_duplicates` and `assessment_studio` match the existing original migration (MD5 respectively `d67a0573d300a15a40d41f96d15e34a2` and `ff39ea2035a6909b239879215c9c1c2a`, after removing carriage returns).

There is no separate registry table, cache or asynchronous synchronization job to clean. `assessment_duplicates` builds its registry dynamically from saved `module_assessments.draft` and `assessment_versions.sheet`. The original function included **every** historical version without checking the current publication pointer or archived/detached curriculum. Consequently superseded questions continued to reserve prompts indefinitely.

The reported Module 05 draft deletion did persist: its saved draft contains zero tasks. Deleting from the editor only changes client state until saving, but that was not the remaining problem here. The immutable published snapshot was untouched, and `module_assessments.published_version` still points to version 1. Those five current published questions must be explicitly withdrawn; silently ignoring them merely because the draft is empty would conceal real active duplicates.

The student link is a separate access check. The hosted module is published, its path is active, and neither is archived. At inspection, none of six tester accounts passed `assessment_module_access` for Module 05. That gate requires completion of lessons in preceding modules. Its unavailable message therefore does not establish that the assessment was withdrawn. The change preserves the gate and does not edit student progress.

## Implementation

The new migration `supabase/migrations/20261210194519_assessment_registry_lifecycle.sql` makes these scoped changes:

- Duplicate detection includes current saved drafts and only the snapshot referenced by `published_version`. Saved drafts still reserve authored questions. Superseded snapshots, withdrawn publications and archived/detached curriculum do not supply published matches. Matching algorithms, same-draft checks, duplicate approval and preview tokens remain enforced.
- Match metadata includes `matching_task_id`, source (`draft` or `published`) and version for diagnosis.
- Admin-only `withdraw` uses the existing registry advisory lock, row lock and optimistic revision/version checks. It inserts a reason, actor, version and timestamp into the new private `assessment_withdrawals` audit table, clears the active pointer and increments the revision. It does not change the saved draft, any snapshot, attempt, outcome or review.
- Republishing uses `max(historical version) + 1`, so withdrawal cannot cause version reuse or a primary-key collision.
- RLS remains enabled on all assessment tables. The new audit table has no direct API grants; the authenticated-admin server path and service-only verified-actor dispatcher control withdrawals. Existing result ownership and review authorization remain enforced.

The existing Studio gains a withdrawal confirmation with a required reason, a saved-change notice, source/version labels on duplicates and a link to the matching assessment. It retains the existing layout and editors. Student attempts, grades, report history, curriculum, challenges, XP and badges are not rewritten.

| Modified file | Reason |
| --- | --- |
| `supabase/migrations/20261210194519_assessment_registry_lifecycle.sql` | Active registry scope, audited withdrawal and monotonic versioning. |
| `src/app/api/assessments/route.ts` | Strict withdrawal payload, existing admin authentication and origin enforcement. |
| `src/lib/assessments/data.ts` | Withdrawal operation, audit and duplicate metadata types. |
| `src/lib/assessments/copy.ts` | English and Arabic withdrawal error messages. |
| `src/components/assessments/studio.tsx` | Confirmation, draft persistence notice and actionable match provenance. |
| `src/app/[locale]/admin/curriculum/assessments/[module]/page.tsx` | Show the last withdrawal reason when unpublished. |
| `tests/assessment-registry.test.cjs` | Reproduce the old behavior before upgrading; verify registry and history after upgrading. |
| `tests/assessment-studio.test.cjs` | Load dependent assessment migrations after the original migration and fixture setup. |
| `tests/{challenge-hub.test,release-flow.test,ui-host}.cjs` | Keep deliberately legacy fixtures before Assessment Studio retirement and its dependent migrations. |
| `scripts/verify-assessment-studio.cjs` | Chrome reproduction, saved deletion, active duplicate rejection, withdrawal confirmation and correct-module publication. |
| `docs/PHASE_4_ASSESSMENT_STUDIO.md` | Document current registry and withdrawal semantics. |

## Verification

- `node scripts/run-tests.cjs`: all 81 tests passed. Includes curriculum import/deletion/restore, publication, progress/rewards, assessment grading/reviews and isolation. The registry suite adds seven reported cases including its parent test.
- `node scripts/run-tests.cjs tests/assessment-registry.test.cjs`: passed again after adding preservation and post-withdrawal review of a second student's pending manual answer.
- `node node_modules/typescript/bin/tsc --noEmit --incremental false`: passed.
- Production `next build`: passed, including lint and type validation. Existing Supabase Edge-runtime and stale Browserslist-data warnings remain.
- `node scripts/verify-assessment-studio.cjs`: passed in installed Chrome against the production build and loopback fixture, including English, Arabic mobile, light mode, student isolation, grading, retry, legacy reports and legitimate duplicate approval. The new five-question scenario verifies that saving an empty draft leaves five active exact matches, cancellation leaves publication intact, confirmed withdrawal persists its reason, and the correct module then publishes without duplicate approval. A previous graded result remains accessible.
- Existing Playwright UI suite: all 21 tests passed. Its initial sandboxed host launch hit an esbuild ancestor-directory permission error; the same local isolated suite passed with the required filesystem access.

The new SQL/API regression reproduces the five stale-source warnings using the old migration, then upgrades the same database. It verifies that an active publication still blocks unapproved duplicates, withdrawal with an empty saved draft clears those matches and Module 04 publishes, superseded and archived sources stop matching, saved drafts still match until cleared and saved, and repeated withdrawal is rejected. Complete historical table snapshots are equal before and immediately after withdrawal, including attempts, grades, review audit, lesson progress, legacy reports, XP and badges. Pending manual reviews can still be completed after withdrawal; prior results and idempotent submission retries remain owner-scoped after republishing versions 2 and 3.

Browser configuration is isolated in a copied workspace under `.test-output/assessment-registry-1796931202972`, with only loopback fixture credentials. The root `.env.local`, production build and development server output were not replaced. Raw local results are in `.test-output/assessment-registry-all-tests.log`, `.test-output/assessment-registry-playwright.log`, and the copied workspace's `build.log`, `browser.log` and `.test-output/assessment-browser.json`. These are correctness tests, not claims about hosted performance.

## Approved live resolution

The owner explicitly approved applying the migration, withdrawing only Module 05's version 1, and publishing Module 04 if fresh validation found no genuine conflicts. These actions completed through Supabase, using the existing admin-verified Assessment Studio transaction logic:

| Check | Confirmed result |
| --- | --- |
| Hosted migration | `20261210194519`, `assessment_registry_lifecycle`; local filename aligned to its recorded version. |
| Module 05 | Revision 11, no current publication, saved draft still empty. Version 1 and its five task IDs remain unchanged in history. |
| Withdrawal audit | Version 1, admin actor, reason recorded, timestamp `2026-12-10T19:46:06.008922Z`. |
| Module 04 schema | Its exact saved draft passed the existing `draftSchema`, including all five task IDs. |
| Module 04 fresh registry preview | Zero warnings after Module 05 withdrawal. |
| Module 04 publication | Revision 7, published version 1, five tasks, empty duplicate approval reason; no override. |
| Genuine active duplicates | A read-only preview of these tasks against Module 05 still returns five exact matches, now correctly identifying Module 04 published version 1. Nothing was saved to Module 05. |
| History preservation | Every pre-existing assessment version has an identical row hash; exactly one new version (Module 04 version 1) was added. |
| Unrelated and student data | Before/after counts and full-row aggregate hashes are identical for all 12 checked tables below. |
| Permissions | Withdrawal audit RLS enabled; anon, authenticated and service roles have no direct read grant. Students cannot execute the dispatcher; the service role retains execution. |

Unchanged table counts: 3 paths, 14 modules, 98 lessons, 294 lesson activities, 8 lesson-progress rows, 7 legacy challenge attempts, 9 bug reports, 14 XP transactions, 6 badge rows, 1 existing assessment attempt, 5 assessment outcomes and 1 review event. The assessment attempt belongs to other existing content; both target modules still have zero attempts. Post-migration security, performance and health checks reported no critical issues.

Local diagnostic backups and hashes are saved in `.test-output/assessment-registry-live-before.json`, `assessment-registry-targets-before.json` and `assessment-registry-live-after.json`. The original function definitions are retained there for review. Student eligibility is unchanged; no real-account submission tests were performed. The new application UI was tested in a production build locally. No remote application hosting deployment was performed; an older running production build must be rebuilt/redeployed to show its withdrawal control.

## Deployment notes and rollback

Only the reviewed new migration was applied. Hosted migration history does not list the manually applied original Assessment Studio migration despite its tables/functions being present. Do not blindly push or replay older migrations to repair that history as part of this fix. Run the matching application revision to expose the new administrator controls. Future accidental publications can be resolved in Studio by clearing and saving the erroneous draft, then withdrawing the publication with a reason; preview the intended module again before publishing.

The database changes accept the previous application's existing operations, so the preferred application rollback keeps this migration in place. If database-function rollback is required, prepare and test a reviewed follow-up migration using the captured definitions while retaining monotonic version allocation; blindly restoring the old allocator after a withdrawal can collide with historical version numbers. Keep the audit table and immutable versions/attempts. Do not drop assessment tables, automatically re-publish withdrawn content or revert current publication pointers. Restoring the old registry intentionally reintroduces historical warnings.
