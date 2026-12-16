# TestCraft 5.2 — Administration and access

14 December 2026 · Local implementation. No hosted writes, role changes, mail or deployment.

## 1. Architecture audited

Next.js 15.5 App Router, localized admin layout, server components, Supabase SSR and RLS. requireAdmin verifies Auth and reads profiles on the current request. Assessment Studio uses the service-only assessment_studio RPC with a separate actor check. The original dashboard performed multiple count and recent-record queries, including challenge decisions, reports, XP and demo readiness. Users loaded all profiles without pagination.

The read-only hosted audit found six tester accounts and one admin. public.user_role contains tester and admin. The signup trigger assigns tester, including when metadata is supplied. No ownership was inferred. The hosted profile UPDATE policy allowed self or admin, and its privilege trigger exempted admins. A direct admin role update was therefore permitted by the existing protections. This remains a hosted exposure until the reviewed migration is applied.

## 2. Overlap and obsolete work

The old Review Queue reads challenge_attempts and bug reports. Current manual grading reads assessment_outcomes and the exact assessment version. Lessons overlapped the curriculum tree. Analytics mixes education with retired challenges. Admin settings duplicated profile details and showed a placeholder. Demo seeding is no longer a dashboard action.

## 3. Navigation

All routes below have a locale prefix. Overview links to /admin. Academy contains /admin/curriculum, /admin/assessments, /admin/assessment-reviews and /admin/achievements. Management links to /admin/users. Secondary links are /admin/archive and the guarded /website preview. The latter renders the actual public component because visiting the root while authenticated redirects to the dashboard. Direct lesson pages highlight Learning Management. Nested Studio and attempt routes highlight Assessments and Assessment Reviews respectively.

## 4. Page decisions

Retained the curriculum importer, path/module controls, lesson list, new/edit/preview/practice routes and Studio at /admin/curriculum/assessments/[module]. The new index lists draft changes and missing published assessments and opens that same editor. The reviews list shows all outstanding manual tasks, including earlier retakes, and filters by historical bilingual path, module, assessment, username and status. Existing ReviewForm and /admin/assessment-reviews/[id] handle revision checks, remarks, private rubrics and review history. The old history=1 link still works.

Archive links to /admin/reviews, /challenges, /reports, /labs and /analytics under the admin prefix. Original nested edit, submission and review URLs remain. Finalizing an archived review no longer invokes the legacy module/path progress writer. Phase 5.1 reward routines remain unchanged. Archived editors retain their legacy presentation inside the new shell.

## 5. Dashboard metrics

- Learners count tester profiles. Invitations can create an unconfirmed tester profile until accepted.
- Published uses active nonarchived paths, published nonarchived modules and lessons, and a current assessment version under such a module. The path rows link to a filtered curriculum. Missing counts published modules with no current version.
- Unpublished counts inactive paths, unpublished modules and unpublished lessons outside the archive. Draft assessment changes compare the saved draft with its published sheet. An empty never-published assessment is missing, not a ready draft.
- Participants count distinct accounts, assessments count distinct assessment IDs, participation counts distinct learner/assessment pairs. Attempts include retakes. Pending counts individual manual tasks. Finalized counts attempts with no pending tasks. Latest follows submission time and ID. Best uses only finalized earned / original total for that account and assessment.
- Six recent submissions link to the actual attempt. No estimated activity or pass rate. Needs attention omits zeroes. Owner-only invitation counts exclude expired offers. The app uses a request-scoped identity check and a single workspace projection per page, without shared private caching. Refresh after writes reads current data.

## 6. Shared experience

Shared theme, language and account dropdowns, logo, theme tokens, portalled dialogs, focus handling and authenticated POST sign-out. My Account uses /admin/settings, account preferences use /settings. Admin form filters use the existing Radix primitives. Existing specialist authoring fields retain their controls. Unsaved draft, grade and lesson edits warn on document unload and regular links. Client-side history and programmatic route changes can still bypass the link warning.

## 7. Directory

Server-side email/username search, role and verification filters, chronological/name sorting, 20-row pages plus one lookahead, responsive account details, completed published lessons, distinct submitted assessments, pending tasks, last 20 attempts, and earned badges. Verification is based on Auth confirmation. No guessed activity, password, tokens or raw metadata. The directory uses the profile username.

## 8. Permissions

| Capability | Owner | Admin | Student |
| --- | --- | --- | --- |
| Curriculum, Studio, grading, archive | Yes | Yes | No |
| User directory, educational history, achievements | Yes | Yes | Own student pages only |
| Promote, demote, invite, resend, revoke | Yes | No | No |
| Change ownership in the app | No | No | No |
| Student progression | No | No | Own only |

## 9. Existing account

Open Users & Access, search by email, check the detail page and confirm Make admin or Remove admin access. Only a confirmed tester can be promoted. Revoking restores tester on the same UUID. Membership in the protected owners table cannot be edited in the app. The SQL transaction checks the current role and rejects repeated transitions.

## 10. Invitations

Admin is the only assignable role. The owner reserves a normalized address before server-side [inviteUserByEmail](https://supabase.com/docs/reference/javascript/auth-admin-inviteuserbyemail). The service records the returned Auth UUID only for a matching unconfirmed invited user. Existing accounts use promotion. The invitee explicitly accepts, and the endpoint calls [verifyOtp](https://supabase.com/docs/reference/javascript/auth-verifyotp) with type invite. It checks the verified account against the pending invitation and current confirmed email before granting access, then sets the SSR session and opens Settings for password setup. No passwords are sent.

Before enabling delivery, configure the server-only ADMIN_INVITE_ORIGIN as the exact HTTPS site origin without a trailing slash, allow the matching /en/admin-invitation?id=… URL in Auth redirects, and configure the [Invite user email template](https://supabase.com/docs/guides/auth/auth-email-templates) with this invitation link. Keep the hash in the fragment, outside server request URLs.

```html
<a href="{{ .RedirectTo }}#token_hash={{ .TokenHash }}">Accept TestCraft invitation · قبول الدعوة</a>
```

A valid Supabase mail setup and authorized sender are required. App expiry is 24 hours, or sooner if the Auth token expires. Resend replaces the prior record and relies on Auth permitting another invitation. Revoke invalidates the administrative grant. It does not delete the Auth account. Auth acceptance of a mail request is not proof of inbox delivery. Failed or interrupted provider calls may require checking the Auth account and cancelling a sending record before retrying.

## 11. Owner bootstrap

After separate approval, a trusted database operator must match the UUID from Auth to the explicitly owner-approved verified existing admin. Only then run the following once, replacing the placeholder. Never use a name, registration order, editable metadata or inferred email. No production identifier is embedded.

```sql
select tc_admin.bootstrap('<approved-verified-admin-uuid>'::uuid);
```

The procedure locks the owner table, rejects repeat initialization, and does not modify the admin enum. The operator action is logged against the approved owner UUID. Recovery or transfer requires a separate reviewed operator procedure.

## 12. Security and audit

Server request authentication, role re-read, strict input schemas, origin checks, service-only RPCs with empty search paths, RLS-protected private tables and transaction-scoped advisory serialization of access changes. Owners remain admins for existing policies. A restrictive update policy scopes profile changes to self. The operator-owned trigger protects role and ID and the owner reference prevents cascading deletion. The service account is trusted and never sent to browsers.

tc_admin.events is operator-only. It records actor, target when known, invitation ID, action, previous and resulting role when applicable, timestamp and outcome, including failed transitions that reach SQL. Requests rejected before SQL are not recorded there. Tokens and passwords are excluded. No production security policies were modified.

## 13. Achievements

Read-only active and archived definitions, bilingual descriptions, award counts and paginated recipient history with recorded dates. No manual awards, rule edits or new XP logic. Phase 5.1 reconciliation and automatic grants stay intact.

## 14. Files

- src/app/[locale]/admin/{layout,page,loading,error}.tsx and {users,settings,assessment-reviews,curriculum,archive,assessments,achievements}/page.tsx
- src/app/[locale]/{website,admin-invitation}/page.tsx, src/app/api/admin/access/route.ts, src/app/globals.css
- src/components/admin/{admin-sidebar,admin-topbar,access-action,filter-select,workspace}.tsx, leave-guard.ts, curriculum/curriculum-workspace.tsx, lessons/lesson-content-studio.tsx
- src/components/layout/account-menu.tsx, src/components/assessments/{studio,review-form}.tsx
- src/lib/admin/{workspace,attempt-review}.ts
- scripts/{student-perf-fixture,verify-platform-stabilization,verify-admin-workspace}.cjs, tests/admin-workspace.test.cjs, tests/fixtures/admin-access.sql
- The migration below and this report. Prior uncommitted Phase 5.1 and registry work remains in the checkout.

## 15. Migration impact

[20261214090000_admin_workspace.sql](../supabase/migrations/20261214090000_admin_workspace.sql) is prepared and tested locally only. It creates tc_admin, owners, invites, events, an open-invitation unique index, bootstrap, guard and profile trigger, admin_access and admin_workspace. It restricts browser profile writes to self and username/avatar on the complete schema, removes broad profile mutation grants and restricts execution of the new functions. The migration neither selects an owner nor sends mail. Apply this file only after approval. Do not replay historical migrations.

## 16. Preservation

Compared local full-row hashes before and after migration for profiles, awards, lessons, lesson progress, versions, attempts, XP and reports. Checked again after role round-trip. The separate assessment and stabilization suites cover populated histories. Hosted inspection used read-only schema and aggregate queries only. No hosted mutation or deployment occurred.

## 17. Executed verification

- node scripts/run-tests.cjs passed 97 reported tests across 20 suites, including the 7 admin PostgreSQL cases (parent included), 9 stabilization cases, Question Registry, Studio and access boundaries. PGlite exercised both the existing fixture and an enum-shaped profile schema. True multi-connection contention was not stress tested.
- Playwright passed 21 existing UI tests. Old challenge tests deliberately run on a historical fixture. They do not imply XP is active.
- Standalone TypeScript and next lint passed. The final isolated Next.js production build passed lint and type validation. Existing Browserslist, Next lint deprecation and Supabase Edge process.version warnings remain.
- Chrome 156 verified the full Phase 5.1 workflow including import, publish, locked access, manual review, final grade, re-login, progression, public stats and zero XP. An initial five-second wait after saving a grade timed out. The full fresh run passed with a twenty-second assertion window.
- Chrome verified dashboard navigation and nested highlights, filters, synthetic promotion and revocation with the prior session, forbidden student and admin requests, cross-origin rejection, protected owner, failed mail request, invite acceptance in a separate browser context, role enforcement, graded history and private reference, EN/AR, query and fragment, keyboard and account menu, logout, light/dark/system, mobile/tablet/desktop and overflow. No critical React or hydration errors were observed. A supplemental run checked 13 distinct dashboard destinations, Studio highlighting, outside dismissal and the completed-review filter.
- Local logs in .test-output/phase52 include final-tests.log, ui.log, build.log, regression-final.log and admin-final.log.

Reproduction uses the existing isolated student fixture with TESTCRAFT_PHASE51=1, TESTCRAFT_PHASE52=1 and TESTCRAFT_BENCH_LATENCY_MS=15 on loopback port 3211. Run a separate production copy at localhost:3210 using the fixture's synthetic keys only and ADMIN_INVITE_ORIGIN=https://testcraft.example.test. Run scripts/verify-platform-stabilization.cjs followed by scripts/verify-admin-workspace.cjs against a fresh fixture. Never deploy the fixture or its configuration.

## 18. Local screenshots

All images use synthetic data. Inventory and identities are test values. These files are in the ignored verification folder on the owner's machine.

[Before dashboard](../.test-output/phase52/before-dashboard.png) · [Before users](../.test-output/phase52/before-users.png)

[Dashboard](../.test-output/phase52/dashboard.png) · [Users](../.test-output/phase52/users.png) · [Account dropdown](../.test-output/phase52/account.png) · [Review](../.test-output/phase52/reviews.png)

[Arabic dashboard](../.test-output/phase52/arabic-dashboard.png) · [Arabic users](../.test-output/phase52/arabic-users.png) · [Mobile drawer](../.test-output/phase52/drawer.png) · [Tablet](../.test-output/phase52/tablet.png)

## 19. Outstanding rollout decisions

Hosted migration, bootstrap UUID and remote deployment require explicit approval. No role was assigned on TestCraft. The new data pages require the workspace migration and server service configuration. Until then they report unavailable on the unmigrated database. Invitation sending remains disabled without the HTTPS origin. The local Auth adapter used a synthetic mailbox. Actual Supabase delivery, sender setup, redirect allowlist, real provider resend behavior and email template are unverified. No staging project exists.

## 20. Manual acceptance

1. In an isolated environment, open Dashboard, compare counts with the published tree and follow missing assessments and draft links.
2. Switch between Arabic and English, try a 390px viewport, keyboard, Escape and all three theme modes. Check account, settings, preview and sign-out.
3. Import a test assessment in Studio. Verify registry matching, publication, gating, submission and a manual review. Compare the recorded version, rubric and original total with the learner's final result.
4. Search for a verified synthetic tester. Promote and demote, then retry privileged requests in the old session. Check the events table as operator. Confirm regular admins cannot grant access.
5. Use a local test mailbox to accept, revoke, expire and resend. Check rejection of wrong identities and repeated acceptance. Verify password setup.
6. Inspect current and archived achievement definitions, dated and undated awards, archive reviews and reports. Check no XP or live learning counter is awarded by historical work.
