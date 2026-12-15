# TestCraft Phase 5.1 — Stabilization report

Date: 2026-12-12. Implemented in the existing Next.js 15.5.28 App Router / React / Supabase application. The preceding uncommitted Question Registry fix and unrelated working-tree changes were preserved.

**Hosted rollout:** the owner explicitly approved this phase's migration. It was applied successfully as 20261212203825 / platform_stabilization. All 21 protected table counts and full-row hashes remained unchanged. No real-student completion, submission or grade mutation was used for testing. Remote application hosting deployment was not performed.

## 1. Confirmed lesson-navigation root cause

The path outline rendered a navigation Link only when both the lesson was completed and canOpen was true. An accessible unfinished lesson therefore appeared as plain selectable text, including the first available lesson in the next module. The authoritative available-ID set already allowed it. No overlay, pointer-events or malformed-slug issue was needed to explain the report.

Links now depend on canOpen, preserve locale and work for keyboard navigation and completed lessons. Locked lessons remain text. Module progression uses preceding published lessons, never assessment submission, score or pending review.

Completion now uses one authenticated transaction for the lesson and parent counters. Repeated completion preserves the original completion timestamp. Academy, paths and profile are revalidated after success. ModuleService fails closed if its authoritative access RPC fails.

## 2. Confirmed dropdown root cause

HeaderSelect placed a transparent native select over a decorative trigger. Opening it showed the browser/OS popup, which could not inherit the trigger's Tailwind menu appearance.

Language and theme now share existing Radix radio-dropdown primitives: themed portal, border, rounding, shadow, spacing, selected indicator, hover/focus, keyboard navigation, Escape, outside-click dismissal, focus restoration and viewport collision handling. Logical spacing supports RTL. Language preserves route/query/hash, and light/dark/system preferences persist.

Browser testing also found that auth form labels targeted generated IDs different from the explicit input IDs or wrapper divs. Email/password/confirmation label associations were repaired without changing authentication or validation.

## 3. Assessment visibility and eligibility

ModuleAssessmentCard is shared by Academy, path outlines, final-lesson views, My Assessments and Progress. Published assessments remain visible while locked, with title/version, task count, maximum points, completed/required and remaining lessons, lock icon, explanation and disabled Start.

The server requires existing preceding-module lesson access plus a nonempty current module whose required published lessons are all completed. Load, grading and new submission enforce it. A copied URL or direct submission cannot bypass the gate. Unpublished and empty-module states are distinct.

Eligible learners can start or retake, open saved results and see pending versus finalized results. The existing user/version-scoped local answer draft remains; no nonexistent server-side Continue Attempt feature is advertised. Historical owned results and idempotent retries remain accessible. Passing or submitting an assessment never gates the next module.

## 4. Active XP and challenge dependencies removed

Confirmed remnants existed in Home's XP metric; Progress's legacy report/challenge queries, rank/level bars and attempts; Profile/Settings XP and level; lesson-completion rewards and challenge-count synchronization; legacy badge conditions; and public challenge/lab/employment wording.

Home, Progress and Profile now use published learning and assessment metrics. Activity redirects to Progress. Active lesson completion no longer reads legacy challenge counters or awards XP. Legacy reward RPC signatures remain compatible but return zero newly awarded XP without changing profile totals or levels.

Historical challenge/report/XP tables, archival routes and authorized administrative reviews remain. Lesson exercises and assessment types remain. Old components/functions are retained at those historical boundaries rather than used for current learner progress.

## 5. Previous badge behavior

The hosted database had six definitions and six user awards. The evaluator checked any completed lesson, any bug report, one/three approved challenges, ten valid reports and a perfect_challenge XP transaction. Unique learner/badge pairs already prevented duplicates.

The interface mainly listed earned names/descriptions. It did not clearly show locked requirements or measurable progress, and most conditions depended on the retired model.

## 6. Final achievement model

The compatible first-lesson definition keeps its UUID/history. Nine additional definitions produce ten active milestones; five incompatible legacy definitions are archived.

| Key | English / Arabic | Exact earning rule |
| --- | --- | --- |
| first_lesson_completed | First Step / الخطوة الأولى | Complete one distinct published lesson. |
| ten_lessons | Dedicated Learner / متعلّم مثابر | Complete ten distinct published lessons. |
| module_master | Module Master / إتقان الوحدة | Complete every required published lesson in a nonempty module. |
| assessment_ready | Assessment Ready / أول تقييم | Submit one valid module assessment; no pass required. |
| high_achiever | High Achiever / أداء متميّز | A finalized attempt with no pending tasks and earned/maximum >= 90%. |
| perfect_score | Perfect Score / الدرجة الكاملة | A finalized attempt with no pending tasks and earned/maximum = 100%. |
| qa_foundations_graduate | QA Foundations Graduate / إكمال أساسيات ضمان الجودة | Complete all published lessons in nonempty qa-foundations. |
| web_testing_graduate | Web Testing Graduate / إكمال اختبار الويب | Same rule for web-application-testing. |
| api_testing_graduate | API Testing Graduate / إكمال اختبار API | Same rule for api-testing. |
| testcraft_explorer | TestCraft Explorer / مستكشف TestCraft | Complete lessons in all three named MVP paths. |

Lesson and assessment submission/review events evaluate verified eligibility automatically. Conflict-safe inserts prevent duplicates and preserve dates. Existing learners can use a same-origin, self-only reconciliation POST; migration does not bulk-backfill awards.

Scores use each immutable attempt's original maximum and exact percentage. A result of 89.6% does not earn the 90% badge. Pending manual tasks cannot grant score milestones. Existing awards with NULL keys/dates remain preserved and earned, without invented dates.

Cards show localized names, exact requirements, professional icons, earned/locked state, recorded dates and meaningful progress. Score milestones show finalized score/threshold, not a misleading lesson-progress bar. Completion milestones are explicitly not professional certification.

## 7. Progress definitions

- Lessons: distinct published/unarchived lesson records with completed_at.
- Curriculum denominator: published modules/lessons under active, unarchived paths.
- Accessible lessons: that set further filtered by module progression and lesson prerequisites.
- Module completion: every required lesson in a nonempty published module.
- Path percentage: completed published lessons / total published lessons; zero when empty.
- Path completion: a nonempty path with all required published lessons complete.
- Participation: distinct assessments submitted; total submissions separately includes retakes.
- Performance: latest result and best finalized percentage using each attempt's own maximum.
- Pending review: outstanding manual task count, independent of learning completion.

Cached legacy counters, report approvals, challenge completions and assessment scores do not inflate lesson percentages.

## 8. Homepage improvements

The public landing remains separate from authenticated Student Home. It includes a stronger bilingual hero, CSS-only illustrative QA workspace, real published inventory, path cards, four learning steps, implemented capabilities and final CTA. Existing logo, fonts, orange brand direction, themes and routes remain.

The animation is explicitly illustrative, uses no extra library and respects reduced motion. There are no fake testimonials, user counts, employment guarantees or certification claims. Root visits retain authenticated Dashboard/Admin redirects.

The anonymous public summary returns counts and path metadata only, with no drafts, answer keys, rubrics or learner data. Its cookie-free cache lasts 60 seconds and is invalidated by assessment publication/withdrawal. Failures are not cached as successful empty statistics.

A read-only hosted query confirmed **3 paths, 14 modules, 98 lessons, 14 published assessments and 70 tasks**. These are verified observations rather than UI constants.

## 9. Footer

Both founder descriptions use the supplied specialization in web/mobile development and software QA. Existing founder name and legitimate social/contact links remain. Current-student wording and obsolete challenge/employment marketing copy were removed. Shared responsive layout and theme tokens remain.

## 10. Files

New:
- supabase/migrations/20261212203825_platform_stabilization.sql
- src/lib/learning/data.ts
- src/lib/learning-catalog/public-summary.ts
- src/app/api/academy/achievements/route.ts
- src/components/learning/{learning-dashboard,achievements,reconcile-achievements}.tsx
- src/components/assessments/module-assessment-card.tsx
- src/components/marketing/qa-workspace.tsx
- tests/platform-stabilization.test.cjs
- scripts/verify-platform-stabilization.cjs
- docs/PHASE_5_1_STABILIZATION.md

Updated:
- Learner home, activity, badges, assessments, lesson, path and profile pages.
- src/components/academy/{home/module-view,progress/progress-dashboard}.tsx
- src/lib/academy/{progress,actions/progress-actions,services/ModuleService,services/ProgressService}.ts
- src/lib/assessments/data.ts and src/app/api/assessments/route.ts
- src/lib/learning-catalog/data.ts
- src/components/layout/{header-select,site-header,tester-footer}.tsx
- src/components/language/language-switcher.tsx and src/components/theme/theme-toggle.tsx
- src/components/ui/dropdown-menu.tsx and src/app/globals.css
- src/components/auth/{LoginForm,RegisterForm}.tsx
- src/components/settings/profile-settings-form.tsx
- src/components/marketing/{copy,marketing-hero,marketing-homepage,marketing.module.css}
- src/i18n/dictionaries/{en,ar}.ts
- tests/{assessment-studio.test,assessment-registry.test,curriculum-import.test}.cjs
- tests/fixtures/{student-perf,student-account}.sql and scripts/student-perf-fixture.cjs

The prior registry migration, studio withdrawal controls, registry tests/report and legacy-fixture cutoff edits remain preserved as preceding work.

## 11. Database change

The additive migration extends badge metadata, creates private metric/eligibility helpers and protected snapshot/public-summary/completion/reconciliation RPCs, installs automatic achievement events and replaces active XP rewards with zero-award compatible replies.

The assessment dispatcher changes only overview/eligibility. Registry locks, duplicate validation, publication tokens, max historical version allocation, withdrawal, grading, ownership and history remain enforced. RLS stays enabled; client badge writes and private-helper execution are restricted.

Apply only the reviewed migration with matching app source. Hosted history includes manually applied older schema changes; do not blindly push or replay old migrations. Rollback should retain history/new awards and must not automatically restore XP or drop achievement/assessment records.

## 12. Data preservation

No hosted learner mutation was used for tests. Root .env.local and development build output were not replaced. Production verification runs in .test-output/phase51-verification with loopback-only fixture credentials, which must never be deployed.

Migration tests compare historical lesson progress, award rows, versions, attempts, outcomes, reviews, reports, challenge attempts and XP hashes before/after. Activity tests verify unchanged XP/profile/report/challenge history, repeated completion and exactly-once awards. NULL-key/NULL-date historical awards are covered.

Live before/after comparisons confirmed unchanged hashes/counts in 21 tables, including 98 lessons, 294 lesson activities, 18 practice attempts, 20 assessment versions, 1 assessment attempt, 5 outcomes, 1 review event, 8 lesson-progress rows, 14 XP transactions and 6 prior badge awards. Paths/modules, profiles, parent progress, reports and legacy history were unchanged. Badge definitions now total 15: 10 active and 5 archived. Anonymous Data API verification returned HTTP 200 with the actual 3/14/98/14/70 published counts. Student roles cannot insert awards, access the private helper schema or execute the service-only assessment dispatcher; anonymous users cannot execute the learner snapshot. RLS remains enabled. Post-migration security/performance/health checks reported no critical issues. Local diagnostics: .test-output/phase51-live-before.json, phase51-assessment-studio-before.sql and phase51-live-after.json.

## 13. Executed tests

- Full Node suites: **90 passed**, zero failures.
- Phase 5.1 PostgreSQL suite: **9 reported cases passed**, including parent case.
- Existing Playwright suite: **21 passed** on isolated fixtures.
- Standalone TypeScript: passed on the final source.
- Standalone next lint --no-cache: passed with no ESLint warnings or errors. The installed Next 15 CLI prints its existing lint-command deprecation notice.
- Final production build: passed, including lint/type validation.
- Final uninterrupted production Chrome workflow: **passed**. It covered lesson navigation before/after assessment submission, actual logout/login, EN/AR routes, locked/direct assessment access, manual feedback, achievements, menu keyboard/style/persistence, accurate anonymous statistics, reduced motion, mobile/tablet overflow and unchanged XP. No critical browser errors or hydration warnings were recorded.

New coverage includes incomplete assessment denial, next-module navigation without passing, historical results, repeated completion, idempotent awards, pending-review exclusion, old-version maxima, empty modules, ownership, anonymous public-summary grants, exact 89.6%/90% thresholds and preserved NULL legacy metadata.

Legacy challenge tests deliberately use their pre-retirement fixture; their XP assertions do not describe the current learner application. Existing stale Browserslist/Supabase Edge warnings remain.

Raw output: .test-output/phase51-{tests,progress-final,playwright}.log and .test-output/phase51-verification/{build,browser,browser-controls}.log.

## 14. Screenshots and measurements

Images are in .test-output/phase51-verification/.test-output/screenshots:
- progress-en-dark.png
- learning-path-ar-mobile.png
- achievements-ar-mobile.png
- homepage-{en,ar}-{dark,light}.png
- homepage-en-tablet.png

[English homepage](../.test-output/phase51-verification/.test-output/screenshots/homepage-en-dark.png) · [Arabic mobile homepage](../.test-output/phase51-verification/.test-output/screenshots/homepage-ar-light.png) · [Progress](../.test-output/phase51-verification/.test-output/screenshots/progress-en-dark.png) · [Arabic achievements](../.test-output/phase51-verification/.test-output/screenshots/achievements-ar-mobile.png)

The isolated images use synthetic fixture content. Its 144 lessons/12 modules are not claims about hosted inventory. The hosted inventory above was measured independently.

A final anonymous, read-only check of the owner's local development app against the hosted Supabase project also rendered the actual 98 lessons and 70 assessment tasks. Screenshots: [English desktop, dark](../.test-output/phase51-live-public-en.png) and [Arabic mobile, light](../.test-output/phase51-live-public-ar.png). These are local development previews, not a remote hosting deployment or production performance measurement.

The isolated production browser uses 60 ms injected backend latency. The final Progress observation was 534 ms ready / 352 ms TTFB, with one auth and two Data API requests, 110 ms measured SQL and 164,509 transferred JavaScript bytes. Cached public observations were 166–250 ms ready / 20–26 ms TTFB, with no backend requests and 161,702 JavaScript bytes. Recorded LCP observations ranged 108–456 ms and CLS was zero in these samples. A separate cold public observation made one summary request. These are isolated observations, not hosted Core Web Vitals, real-user performance or a controlled before/after comparison. The final JSON explicitly records completedWorkflow=true and errors=[].

## 15. Remaining limitations

The hosted database migration is applied and verified; remote hosting deployment is not included. Rebuild/redeploy an older production application with the matching source. The local migration filename was aligned to the hosted recorded version.

No separate staging project exists. Tests use synthetic accounts and local PostgreSQL rather than destructive real-student activity. Existing learners can reconcile eligibility; migration does not bulk-award all users. Public inventory changes outside assessment publication/withdrawal can take up to the 60-second TTL to appear.

The older standalone Phase 4 browser harness predates the new own-module eligibility and menu contracts. The Phase 5.1 harness tests the current contracts. Historical reports keep their original results.

## 16. Owner verification

1. Open accessible unfinished and completed lesson titles in English and Arabic, including keyboard navigation.
2. Inspect a published assessment before the final lesson: count, points, lock and explanation. Try its direct URL; it must remain unavailable.
3. Complete the final published lesson and open the next module without submitting an assessment.
4. Submit an assessment and repeat navigation while failed/pending, after refresh and after logout/login.
5. Review a synthetic manual answer; check owner feedback, exact finalized score and appropriate milestones.
6. Reconcile achievements twice: no duplicate awards or date replacement. Verify archived/missing-date awards remain earned.
7. Check language/theme selection, focus return, Escape, outside click and persisted light/dark/system settings.
8. Inspect Home, Progress, Profile and Settings for meaningful metrics and no active XP/level/challenge bars.
9. Compare public statistics with approved published inventory; check both themes, desktop/tablet/mobile, reduced motion and no horizontal overflow.
10. Verify founder wording, logo/contact links and auth back links. Continue manual QA with test accounts before Beta.
