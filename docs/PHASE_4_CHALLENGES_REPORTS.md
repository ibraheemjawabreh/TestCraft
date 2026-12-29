# TestCraft Phase 4 — Challenges and reports

> **Historical record.** Features, counts and operational steps reflect an earlier phase. Use the [current overview](../README.md) for v1.0.0. Verify schema prerequisites before running any historical instructions.

The implementation is on `codex/testcraft-phase-4`, based on the verified Phase 3 and hydration checkpoint `1b88dba`. The [Phase 1](PERFORMANCE_PHASE_1.md), [Phase 1.5](PERFORMANCE_PHASE_1_5.md), [Phase 2](PHASE_2_HOMEPAGE_LEARNING_PATHS.md), and [Phase 3](PHASE_3_NAVIGATION_PROFILE.md) handoffs informed the route, authorization and benchmark choices.

## Architecture and student flow

`profiles` owns student identities. A challenge attempt belongs to a student and a challenge. A bug report has its own owner and challenge and may reference an attempt. Report decisions, classifications, comments and timestamps live on `bug_reports`. The attempt has a separate decision, reviewer feedback, pass flag and awarded XP. XP and badges use the existing `curriculum_award_challenge` and `curriculum_badges` functions.

Previously both challenge readers could write attempts on a GET. Practical details repeated the challenge and attempt reads, loaded full report bodies, mounted the simulator immediately, and showed a short report sidebar. The legacy challenge and Reports pages had different forms and status labels.

The Challenge page now shows its overview, localized instructions, stored attempt state, earned XP when present, workspace, and **My Bug Reports**. The list loads eight rows and checks for a ninth. Report previews show the submitted observation, date, status, related attempt and reviewer comments when present. **View report** loads the full record in the same challenge, including reproduction steps, expected and actual behavior, environment, evidence link and saved review details. Submitted reports stay read-only. A new attempt after a terminal decision remains distinct from its history. Completion and awarded XP are read independently of the latest attempt. A reviewing attempt accepts no further submissions.

Start and Continue make an explicit POST. Opening a page, following an RSC prefetch, opening report details or toggling the form does not write a report, attempt or reward. The interactive applications use the existing authenticated simulator. The student form keeps the entered text on failure, sends a request ID, and reloads the report history after a successful save. Students see the persisted review on a later visit or reload.

Report status labels map to the real `Pending`, `Reviewed` and `Rejected` values. A confirmed bug and a request for improvement are classifications. They remain separate from report and attempt decisions. Unknown states have a neutral label. There is no report revision workflow in the existing backend.

## Compatibility and administration

- The student header and footer no longer offer a primary Reports destination. Profile retains a secondary **Report archive** link. The original archive route still lists searchable historical summaries for the signed-in owner.
- The protected archive detail route resolves the report by ID and owner first. It redirects a report with a readable published challenge into that Challenge. A report whose challenge is unavailable or absent is still rendered in the archive. The redirect uses an internal route assembled from database IDs.
- Admin Reports remains available. Reports with attempts link to the existing attempt reviewer. Reviewers can inspect the submitted fields, environment and evidence. The detailed and quick reviewers use the same server-validated finalization service.
- Finalization locks the attempt, applies the report updates and calls the existing XP function in one transaction. A same-decision retry returns the stored result. A conflicting second decision or a review whose pending report list changed is rejected. The review page displays a saved decision and its awarded XP as read-only. Existing module unlocking and path synchronization run through the established progress service after a passing approval.

## Hosted inspection and deployment dependency

Read-only Supabase inspection found **9 reports, 7 attempts and 3 active challenges**. All three active practical challenges lack a module link. The gate allows published standalone challenges and continues to enforce the existing prerequisite rule for linked modules. A challenge linked only to a lesson requires access to and completion of that lesson. No existing associations were changed.

The hosted schema is missing the report context columns, request-ID index, report review guard, admin review read RPC, practical gate and simulator session tables that the repository already expected. Existing RLS restricts report reads to owners and administrators and reserves report updates for administrators. The shared authenticated role could still select practical configuration and private report match IDs at inspection time. The new app never selects those fields for student rendering. The migration closes the direct Data API exposure through column grants and a protected admin read path.

Review the [Phase 4 migration](../supabase/migrations/20261108181006_challenge_report_hub.sql) and the existing [server-side simulator migration](../supabase/migrations/023_practical_lab_sessions.sql) together. The Phase 4 migration adds context fields and indexes without rewriting or deleting historical rows, restores the review guard, and adds scoped start, submit and finalization functions. Preflight found no duplicate open attempts. Recheck before deployment because the unique index deliberately rejects a database with duplicate open attempts. The simulator migration is needed on environments without its tables and RPC. Practical simulation also needs the existing server-only service-role configuration. The normal local environment does not have that setting.

Neither migration was applied to the hosted project. The proposed deployment needs a reviewed database backup and staged application/database rollout. The read paths handle older reports without the context columns. Writes require the new transaction functions. For rollback, use the pre-deployment application and the authorized database backup if compatibility requires it. Prefer retaining newly recorded context and request IDs, and keep the restricted column grants in place while repairing any client compatibility issue.

## Ownership and security

- Owner-scoped reads filter by verified user, challenge and selected report where applicable. RLS remains effective. Evidence links are displayed to the report owner or authorized reviewer only. The app validates HTTP/HTTPS links and does not fetch evidence or create signed URLs. Access at the external destination is controlled by its provider. The hosted storage inventory has no report-evidence bucket.
- POST handlers derive identity from Supabase Auth, validate the origin and input, and use database ownership and attempt-state checks. The legacy form field for a lab template cannot set the persisted association. The SQL transaction derives it from the challenge.
- Raw practical configuration, hidden bug definitions, matched bug IDs and reward metadata are excluded from student reads. The simulation keeps its existing private state. The start response contains only explicitly allowlisted demo login settings. Report content is rendered as text.

## Modified areas

| Area | Files |
| --- | --- |
| Student routes and reads | `src/app/[locale]/academy/challenges/[id]/page.tsx`, `academy/reports/{page,[id]/page}.tsx`, `src/lib/academy/{challenges,reports,report-evidence}.ts`. Removed the duplicate `challenge-lab.ts` reader. |
| Challenge and report UI | `src/components/academy/challenges/{challenge-lab-page,challenge-workspace,challenge-report-detail,my-challenge-reports,bug-report-form,report-status}.tsx`, `src/components/academy/reports-table.tsx`, `src/components/layout/tester-footer.tsx`, and `src/i18n/{challenge-reports,account-copy}.ts`. Removed the duplicate legacy report form. |
| Mutations and validation | `src/app/api/academy/{challenges/start,reports,lab}/route.ts`, `src/middleware.ts`, `src/lib/validations/{bug-report,report-review}.ts`, and `src/types/database.types.ts`. |
| Admin review and management compatibility | `src/lib/admin/{attempt-review,challenges,practical-challenges,analytics,dashboard}.ts`, `src/app/api/admin/challenges/duplicate/route.ts`, `src/app/[locale]/admin/{reports/page,reviews/actions,challenges/api/review-attempt/route}.ts[x]`, and `src/components/admin/{challenges/review-form,reviews/quick-review-dialog}.tsx`. |
| Database and verification | `supabase/migrations/20261108181006_challenge_report_hub.sql`, `scripts/{student-perf-fixture,measure-challenge-hub,measure-student-account}.cjs`, `tests/{challenge-hub,challenge-duplicate,curriculum-import}.test.cjs`, `tests/{ui-entry.tsx,ui-host.cjs}`, and `tests/fixtures/{student-account,student-challenge-hub}.sql`. |

## Performance

The page loads bounded attempt summaries with the challenge in one request. After the canonical challenge ID is known, history, prerequisite state and a selected detail load in parallel where applicable. The simulator and report form are loaded after the student opens a workspace. No application dependencies were added.

Seven samples per build in Chrome 156.0.8078.80 used the same loopback database fixture and 60 ms artificial delay per backend request. The comparison uses production-mode builds of `1b88dba` and Phase 4, with fresh browser contexts and the same student, locale and challenge. Ready time includes browser navigation and the first report title becoming visible. JavaScript is the sum of same-origin encoded response bodies.

| Challenge page metric | Phase 3 median | Phase 4 median |
| --- | ---: | ---: |
| Challenge and report summary ready | 978.4 ms | 670.3 ms |
| Document TTFB | 612.1 ms | 358.2 ms |
| LCP | 968 ms | 644 ms |
| JavaScript | 205,978 B | 157,150 B |
| Database requests | 6 | 4 |
| Auth requests | 2 | 1 |

The first opening on a fresh database generated three attempt or progress write requests before Phase 4. It generated zero after, as did the other six visits and an explicit RSC prefetch. The old Challenge-to-Reports archive transition took 396.9 ms. Opening an individual report with its full details in the Challenge took 893 ms. The old interface had no equivalent detail transition. The new transition still refreshes the Challenge server route and waits for its authorized data reads. It remains a measurable delay.

| Core student regression check | Phase 3 ready | Phase 4 ready | DB/Auth before and after |
| --- | ---: | ---: | ---: |
| Academy | 702.1 ms | 687.2 ms | 8 / 1 |
| Lesson | 714.4 ms | 756.3 ms | 5 / 2 |
| Academy → lesson | 949.0 ms | 972.0 ms | 5 / 2 |

Academy was 2.1% faster in the final run. Opening a lesson was 5.9% slower and the Academy-to-lesson transition was 2.4% slower. Database payloads and counts matched. Academy and lesson each added 80 bytes of JavaScript and the transition stayed at 4,068 bytes. An earlier Phase 4 run measured 722.5, 771.9 and 975.4 ms for the same scenarios, so the small samples leave the timing differences uncertain. These are isolated browser measurements with simulated latency.

## Verification

Hosted verification was read-only. The end-to-end path uses a production Next.js build, the real route handlers and Supabase SDK, and the local PostgREST adapter executing SQL in isolated PGlite. The tests use two students and an authorized administrator.

- **67 Node tests passed** across all suites, including the long Arabic report request and the new database regression scenarios.
- **18 component and flow tests passed in Chrome** on the isolated UI test host, including the existing lab, admin review, curriculum import, deletion and backup tests.
- **3 additional Playwright tests passed in Chrome** on the normal production build. They covered bilingual login and protected navigation, public curriculum JSON attachment headers and anonymous download errors.
- The isolated and normal production builds and the standalone TypeScript check passed. The normal build points at the configured Supabase host and contains no loopback fixture URL or key. The builds used cached Google font responses. The existing Supabase Edge `process.version` warning and the local Webpack cache snapshot warning were non-blocking.
- The Chrome challenge scenario verified write-free navigation and prefetch, explicit start and reuse, a malformed-email defect in the actual simulator, required fields, preservation on failure, report submission and retry, pending status and full details, and saved reviewer feedback after an approval through the real admin screen. A later approval without a pass kept the earlier completion and XP visible.
- The Chrome isolation checks verified that the second student could see only their own history and could not start the locked linked challenge. Bookmarked links remained available to their owners, including a standalone historical report. Arabic RTL was exercised at 390 px and English LTR at 1,280 px.
- The SQL checks exercised real report and review functions, permission denials, private configuration and hidden-bug access, the submission lock during review, stale and conflicting decisions, repeated approval, rejection, XP and badges. The existing student browser suite verified guest, forged and expired sessions, write-free prefetch, one lesson completion award, refreshed lesson navigation and second-student isolation.

Screenshots from the isolated application show the [pending report](phase-4-screenshots/pending-en.webp), [reviewed report and feedback](phase-4-screenshots/reviewed-en.webp), and [Arabic mobile history](phase-4-screenshots/history-ar-mobile.webp). They use synthetic accounts and records.

## Reproduce locally

Use the [Phase 2 loopback production setup](PHASE_2_HOMEPAGE_LEARNING_PATHS.md#reproduce-locally). The app listens on port 3210 and the fixture on 3211. For the isolated app process set `SUPABASE_SERVICE_ROLE_KEY=testcraft-perf-service`. For the baseline run the Phase 4 fixture with `TESTCRAFT_PHASE4_BASELINE=1` and serve a production build of `1b88dba`. Start a fresh fixture for each verification or measurement run that needs an initial database state.

```powershell
node scripts/measure-challenge-hub.cjs before
node scripts/measure-student-perf.cjs .test-output/phase4-student-before.json --core
node scripts/measure-challenge-hub.cjs after
node scripts/measure-student-perf.cjs .test-output/phase4-student-final.json --core
node scripts/measure-challenge-hub.cjs verify
node scripts/measure-student-perf.cjs --verify
node scripts/run-tests.cjs
```

The challenge benchmark writes per-sample results to `.test-output/phase4-hub-{before,after}.json`. The verification mode takes screenshots in `.test-output/phase4-screenshots`.

## Phase 5 dependencies

The pending hosted database and server configuration review is the release dependency for this work. A new evidence upload system, a report revision workflow, new practical applications and new curriculum were outside Phase 4.
