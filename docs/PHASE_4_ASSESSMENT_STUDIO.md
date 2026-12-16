# TestCraft Phase 4 — Assessment Studio

Implemented on **codex/testcraft-assessment-studio** in the existing Next.js App Router application. The working branch retains the preceding Phase 3.5 navigation, authentication, theme and branding changes.

## Architecture and inventory

The prior Academy loaded paths and lessons through Supabase under the student's verified session. Curriculum RPCs enforced publication, prerequisites and module progression. Lesson exercises and the legacy Challenge and Bug Report system were independent parts of that model. Existing reports and XP still use their original data and review flow.

A read-only aggregate query on the hosted TestCraft database returned 3 paths, 14 modules, 98 lessons (all published), 3 legacy challenges (all marked active), 7 challenge attempts, 9 bug reports, 9 XP ledger entries and 6 student badge records. The assessment tables and the previous Challenge Hub start RPC were absent at inspection. Local tests use isolated synthetic records.

Related implementation reports include [Phase 1](PERFORMANCE_PHASE_1.md), [Phase 1.5](PERFORMANCE_PHASE_1_5.md), [Phase 2](PHASE_2_HOMEPAGE_LEARNING_PATHS.md), [Phase 3](PHASE_3_NAVIGATION_PROFILE.md), and the [legacy challenge and report implementation](PHASE_4_CHALLENGES_REPORTS.md). The current Phase 3.5 source keeps the public landing separate from Student Home and supplies shared bilingual headers, theme controls and the original logo.

## Data model and versioning

| Table | Contents |
| --- | --- |
| module_assessments | One container per module. Holds an editable draft, revision, stable source module UUID and current published version. |
| assessment_versions | Immutable bilingual task snapshot, private grading rules, module and path labels, lesson-coverage fingerprint and duplicate approval reason. |
| assessment_attempts | Version, owner, idempotency key, submission time, total points, earned points and pending review count. |
| assessment_outcomes | Submitted answer, task points, status, manual-review revision and student-facing feedback. |
| assessment_review_events | Append-only record of grading, corrections and reopening, with reviewer, timestamp and reason. |

The migration backfills empty drafts and seeds a draft after a module insert. Deleting a module detaches its assessment from the live curriculum and keeps its snapshots and attempts. Restoring a module with its original UUID reattaches the original assessment. The publication transaction changes a pointer to a new immutable version. A submission for a version that changed in the meantime gets a conflict and can reload. An identical submission request returns the existing attempt.

## Legacy retirement

The student header links to **My Assessments**. The old catalog URL redirects there. Old challenge detail URLs redirect to the owner's report archive or a specific owned report. Student-facing lesson and module views no longer load legacy challenges, and the assessment entry points are tied to the module's published assessment. The lesson practice UI filters out old module-level activity questions and keeps lesson-specific exercises. The module gate still enforces lesson completion and prerequisites. The legacy lab entry gate blocks new student sessions after the migration, and the legacy Admin archive and review routes retain authorized historical access.

The assessment migration leaves the existing challenge, report, lesson, progress, XP and badge records in place. Assessment submissions and manual grades do not call XP, badge, certificate or AI services.

## Task types

| Type | Authoring and grading |
| --- | --- |
| Single Choice | Bilingual choices and one answer. |
| Multiple Answers | Selected set comparison. Optional partial credit subtracts one correct selection for each incorrect one, floors at zero and rounds to the nearest point. |
| True / False | Explicit Boolean key. |
| Matching | Bilingual items and targets, with a unique correct target per item. |
| Ordering | Complete ordered sequence of item IDs. The learner can reorder with keyboard-accessible buttons. |
| Fill in the Blank | Explicit alternatives. Unicode NFKC, case-insensitive matching, and collapsed whitespace. Punctuation and Arabic diacritics remain significant to answer grading. |
| Categorization | Bilingual items and categories with reusable targets. |
| Find the Mistake | Structured choice about the authored example. |
| Scenario | Structured choice about the authored QA scenario. |
| Fix a Bug Report | Written correction scored by a reviewer using a private bilingual rubric. |
| Write Test Cases | Written test design and manual grading. |
| Open Scenario Analysis | Written reasoning and manual grading. |
| Short Answer | Written answer and manual grading. |
| Interactive Web Testing | Controlled registration form with deterministic replay of valid or empty input, or manual evaluation of a written observation. |
| API Testing Playground | First-party same-origin synthetic product lookup. The student configures the product ID, sends a real request, inspects its HTTP status and JSON, and submits that observation. The grader replays the selected case on the server. Cases cover a valid product, missing product and invalid ID. |

The practical adapters use fixed synthetic data and do not make outbound requests. They use no credentials or historical challenge fixtures. The shared task contract accepts additional task types through a validated definition and a renderer. Automatic grading returns typed outcomes. Manual outcomes enter the reviewer workflow and use the same score contract, so a future optional provider can be integrated without changing attempt persistence.

## Administrator workflow

1. Open **Learning Management**, expand a module, and choose **Module Assessment**.
2. Review the lesson list and learning objectives. Pick a task template, enter both languages, set points and select the grading rule. The draft can be saved before authoring is complete.
3. Use **Preview and check duplicates** to run the same task controls the learner sees. Reorder tasks or remove draft entries as needed.
4. Publish a valid, nonempty draft. When duplicate warnings exist, review the matches and supply a reason to approve legitimate progression.
5. Use the studio to see submission counts, questions scoring below full credit, pending counts, coverage and paginated attempts.
6. Use **Assessment Reviews** for manual answers. The active queue ranks by the latest pending answer per student, assessment and task. All manual submissions remain visible in history. The reviewer can grade, use a feedback template, correct a grade, or reopen a review with a reason.

A lesson addition, removal, objective change or publication change invalidates the lesson-coverage fingerprint. Learning Management and the studio display a warning until the administrator reviews and republishes. Publication checks the current fingerprint again. The published sheet remains available while an administrator edits a draft.

### Import

Use **Import assessment JSON** in the studio. Its format identifier is **testcraft-assessment-v1**, with a tasks array matching the [assessment validation schema](../src/lib/assessments/model.ts). Import appends validated items to the editable draft, reports field paths for invalid items and runs the student preview and duplicate check. It does not publish or replace a published version. An import can include any supported task type and must provide bilingual content, valid points and appropriate keys or rubrics.

### Duplicate detection

Publication and preview compare each task against current saved drafts and the current published version across paths. Superseded versions and archived or detached curriculum remain in history without contributing matches. Matches include exact prompts, normalized text (Unicode NFKC, lowercased, punctuation and Arabic decoration removed), Jaccard token similarity of at least 0.75 for texts with four distinct tokens, the same skill and scenario, and the same deterministic practical check. A warning shows the module, prompt, source and published version, with a link to its studio. Approval requires a reason and the matching preview token. Draft edits and registry changes invalidate that token. An advisory transaction lock serializes saves, publication and withdrawal so a concurrent author cannot bypass registry checks.

Removing tasks edits the local draft until **Save draft** persists it. An unsaved-changes notice makes this explicit. Saving an empty draft does not withdraw its published snapshot. Administrators can use **Withdraw published assessment**, confirm a reason, and remove the active publication pointer while retaining versions, attempts, reviews and grades. The saved draft remains a question-bank reservation until it too is cleared and saved. Republishing allocates the next historical version number. See the [registry incident investigation and rollout](ASSESSMENT_REGISTRY_FIX.md) and migration `20261210194519_assessment_registry_lifecycle.sql`.

## Student workflow

**My Assessments** groups modules by learning path and shows task count, availability, the latest attempt, best final percentage, attempt count and pending reviews. The module outline and last lesson link to **Practice Module** for published assessments. Opening or prefetching an assessment performs no attempt writes. Answers are saved in the browser tab during an attempt, scoped to user, module and version. The learner can move between tasks, submit without a timer, inspect feedback and retry. A score never gates a later module.

Each result shows the score for its original version, the submitted responses, correct answers and explanations for automatic tasks, and the state and score for manual tasks. Pending review yields a provisional total. Results can link to currently published related lessons. Attempt history is paginated.

## Authorization and concurrency

All five tables have RLS enabled and are inaccessible directly through the student or administrator browser role. The Next.js service uses one restricted RPC after checking the verified Supabase Auth identity. The database checks the actor's role and, for students, the module gate and attempt ownership. Student input carries answers and a request ID. The grading key, private rubric, score, role and user ID cannot be supplied by the student or obtained before submission. The student sheet explicitly omits keys, explanations and rubrics. Student result rendering includes automatic explanations after submission and excludes private review rubrics. [Supabase Data API grants and RLS](https://supabase.com/docs/guides/api/securing-your-api)

Cross-origin mutations are rejected and request bodies are bounded. Submission uses a per-student lock, unique request ID and a short burst window of 12 attempts per minute. Attempts remain unlimited across windows. Review updates lock the attempt and compare the task's review revision before recording a correction. Publishing compares the draft revision and locks the question registry. Reading and previewing do not create attempts.

## Deployment and rollback

Review the [assessment migration](../supabase/migrations/20261110183924_assessment_studio.sql) in an isolated environment first. The existing archive fields and lesson navigation RPC were verified on hosted TestCraft. The previous [Challenge Hub migration](../supabase/migrations/20261108181006_challenge_report_hub.sql) is a separate prerequisite for the preceding legacy review and report compatibility code. Its start RPC was absent on the hosted project. Review both migration histories before deploying.

Save the current definitions of curriculum_can_read_module, curriculum_can_enter_lab, curriculum_path_status and curriculum_lesson_navigation with the regular database backup. Verify the server-only SUPABASE_SERVICE_ROLE_KEY, apply the reviewed migrations and deploy the matching application in a coordinated release. Compare legacy record counts, verify draft counts, confirm authenticated and anonymous routes and open a historical report. Publishing assessment content is a separate admin action.

If rollback is needed, restore the previous application revision and the four captured function definitions in a new reviewed migration. Preserve the assessment tables and stored attempts so they can be accessed after redeployment. The hosted database was read only in this phase.

## Modified areas

| Area | Files |
| --- | --- |
| Database | supabase/migrations/20261110183924_assessment_studio.sql |
| Assessment domain and API | src/lib/assessments/{model,grade,data,copy}.ts, src/app/api/assessments/route.ts |
| Student pages and controls | src/app/[locale]/academy/assessments, src/components/assessments/{attempt-form,task-input,summary}.tsx |
| Admin pages and controls | src/app/[locale]/admin/curriculum/assessments, src/app/[locale]/admin/assessment-reviews, src/components/assessments/{studio,review-form}.tsx, src/app/[locale]/admin/curriculum/page.tsx, src/components/admin/{admin-sidebar,curriculum/curriculum-workspace}.tsx |
| Academy, access and legacy routes | src/lib/academy/services/{LessonService,ModuleService,ProgressService}.ts, src/app/[locale]/academy/{lessons/[id],challenges,challenges/[id],reports/[id]}/page.tsx, src/app/[locale]/admin/challenges/page.tsx, src/components/academy/{home/module-view,learning/lesson-actions,progress/progress-dashboard}.tsx, src/app/api/academy/activities/route.ts, src/components/layout/site-header.tsx, src/lib/auth/{require-admin,learning-redirect}.ts, src/middleware.ts |
| Verification | tests/assessment-studio.test.cjs, scripts/{verify-assessment-studio,student-perf-fixture,measure-student-perf,measure-student-account,measure-lesson-completion}.cjs, tests/{challenge-hub.test,release-flow.test,ui-host}.cjs |

## Isolated Chrome measurements

The production build used the existing loopback Supabase adapter with 60 ms of injected latency per backend request. The rows below are individual workflow observations, timed until the relevant UI was ready. TTFB is for full document navigations. Auth and Data API counts come from the adapter and can include requests triggered by navigation. SQL time is the sum of measured PostgreSQL execution time. These measurements do not establish hosted performance.

| Scenario | Ready, ms | TTFB, ms | Auth / Data API requests | SQL, ms |
| --- | ---: | ---: | ---: | ---: |
| My Assessments | 569.5 | 284.8 | 2 / 4 | 28.6 |
| Open assessment | 404.4 | 260.9 | 1 / 2 | 11.1 |
| Run a synthetic API request | 141.8 | — | 1 / 0 | 0 |
| Submit and display provisional result | 928.3 | — | 2 / 5 | 21.2 |
| Open assessment reviews | 484.8 | 308.8 | 2 / 2 | 4.9 |
| Open graded result | 437.5 | 321.9 | 1 / 3 | 6.0 |

Opening an assessment, a result or a review page loads only that sheet or page of records. Assessment status on Academy and at the end of a module rides on the existing path and lesson navigation RPCs. Academy no longer fetches legacy challenge attempts to render the module list.

### Core routes

The existing Phase 1 harness ran seven Chrome trials per scenario with the same 60 ms adapter delay. Historical medians are from the [Phase 3 performance report](PHASE_3_NAVIGATION_PROFILE.md#performance) and are a reference from a separate run.

| Scenario | Historical → current ready median, ms | Historical → current Data API / Auth | Historical → current JS bytes |
| --- | ---: | ---: | ---: |
| Academy hard load | 736.6 → 654.8 | 8 / 1 → 7 / 1 | 154,198 → 162,626 |
| Lesson hard load | 787.5 → 670.0 | 5 / 2 → 5 / 2 | 158,075 → 166,582 |
| Academy to lesson | 944.5 → 942.1 | 5 / 2 → 5 / 2 | 4,068 → 4,147 |

The median revisit made zero progress writes in all three scenarios. The slowest of seven Academy samples took 1,510.3 ms, and the hard-load JS payloads increased relative to the historical run. A new paired hosted run is still needed to determine the effect on tail latency. Raw results are in the local test output files assessment-browser.json and assessment-core-perf.json.

## Reproduce and screenshots

Use the [loopback production setup](PHASE_2_HOMEPAGE_LEARNING_PATHS.md#reproduce-locally) with the current source. Run the fixture on port 3211 and start the production build on port 3210. Use the test-only server credential SUPABASE_SERVICE_ROLE_KEY=testcraft-perf-service. The Chrome studio scenario needs an empty bank and expects a fresh fixture process. Rebuild with the project environment after testing.

```powershell
node scripts/run-tests.cjs
node node_modules/typescript/bin/tsc --noEmit
node scripts/verify-assessment-studio.cjs
node scripts/measure-student-perf.cjs .test-output/assessment-core-perf.json --core
node scripts/measure-student-perf.cjs --verify
```

The new Chrome scenario covers module navigation from Learning Management, draft authoring, bilingual question import, student preview and publish, automatic grading, an actual synthetic API response, retry and saved results, manual review and feedback, duplicate approval, two-student isolation and legacy report access. The isolated PostgreSQL suite also tests new lesson coverage, republishing, optimistic review revisions, a stale submission, and module progression without a legacy challenge or assessment score.

The final Node run passed 73 cases, including the existing curriculum deletion, backup restore, import, publishing, lesson practice and reward contracts. The existing Playwright suite passed all 21 cases. It still tests the previous challenge workflow on its pre-retirement fixture, while the new Chrome and SQL tests verify retirement and history on the current migration. The Academy browser regression passed verified access, read-only prefetch, session refresh, progress ownership, exactly-once lesson XP and bilingual path switching. The existing site journey, account menu hydration and standalone TypeScript checks also passed.

- [Assessment Studio in English](phase-4-assessment-screenshots/studio-en.jpg)
- [Manual review queue](phase-4-assessment-screenshots/review-en.jpg)
- [Student assessment in Arabic, light mode on mobile](phase-4-assessment-screenshots/student-ar-light.jpg)

## Limits

The registry's language matching is deterministic. It cannot reliably identify paraphrases with few shared words or fully different scenario metadata. The practical adapters currently cover the registration form and product lookup. The study bank accepts up to 40 tasks per assessment, and the mutation endpoint bounds each payload to 2 MB. Attempt limits do not accumulate across the short submission-rate window. Hosted migration and performance validation await an approved deployment.

