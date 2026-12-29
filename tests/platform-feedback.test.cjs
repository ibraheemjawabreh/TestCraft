require('../scripts/register-ts.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const Module = require('node:module')
const { PGlite } = require('@electric-sql/pglite')

const ADMIN = '00000000-0000-4000-8000-000000000001'
const STUDENT_A = '00000000-0000-4000-8000-000000000002'
const STUDENT_B = '00000000-0000-4000-8000-000000000003'

test('feedback sanitization strips sensitive URL parameters and summarizes user agent safely', () => {
  const { sanitizePagePath, summarizeUserAgent, sanitizeFeedbackContext } = require('../src/lib/feedback/sanitize.ts')

  assert.equal(
    sanitizePagePath('https://testcraft.example/en/academy/assessments/123?token=secret&code=abc#frag'),
    '/en/academy/assessments/123',
  )
  assert.equal(sanitizePagePath('/ar/academy/lessons/45?session=xyz&answer=1'), '/ar/academy/lessons/45')
  assert.equal(sanitizePagePath('   '), undefined)

  assert.equal(
    summarizeUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0'),
    'Edge 131 · Windows',
  )
  assert.equal(
    summarizeUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1'),
    'Safari 18 · iOS',
  )

  const ctx = sanitizeFeedbackContext(
    { page_path: '/en/academy/home?secret=123', locale: 'en' },
    'Mozilla/5.0 (X11; Linux x86_64) Gecko/20100101 Firefox/133.0',
  )
  assert.equal(ctx.page_path, '/en/academy/home')
  assert.equal(ctx.locale, 'en')
  assert.equal(ctx.browser, 'Firefox 133 · Linux')
  assert.equal(ctx.app_version, process.env.NEXT_PUBLIC_APP_VERSION || process.env.npm_package_version || undefined)
})

test('feedback Zod schemas enforce categories, lengths, control chars, and strict objects', () => {
  const { feedbackSubmissionSchema, adminFeedbackUpdateSchema } = require('../src/lib/feedback/model.ts')

  const valid = feedbackSubmissionSchema.safeParse({
    request_id: ADMIN,
    category: 'technical_issue',
    subject: 'Broken button on lesson view',
    description: 'Clicking the next lesson button does not navigate on mobile.',
    steps_to_reproduce: '1. Open lesson 2. Tap Next',
    page_reference: '/en/academy/lessons/1',
    context: { page_path: '/en/academy/lessons/1', locale: 'en' },
  })
  assert.equal(valid.success, true)

  // Rejects invalid category, short subject/description, control chars, and extra injected fields
  assert.equal(
    feedbackSubmissionSchema.safeParse({
      request_id: ADMIN,
      category: 'invalid_category',
      subject: 'Valid subject',
      description: 'Valid description longer than ten chars.',
    }).success,
    false,
  )
  assert.equal(
    feedbackSubmissionSchema.safeParse({
      request_id: ADMIN,
      category: 'content_error',
      subject: 'Hi',
      description: 'Too short',
    }).success,
    false,
  )
  assert.equal(
    feedbackSubmissionSchema.safeParse({
      request_id: ADMIN,
      category: 'content_error',
      subject: 'Null\x00byte',
      description: 'Valid description longer than ten chars.',
    }).success,
    false,
  )
  assert.equal(
    feedbackSubmissionSchema.safeParse({
      request_id: ADMIN,
      category: 'general_feedback',
      subject: 'Valid subject',
      description: 'Valid description longer than ten chars.',
      priority: 'critical', // user cannot supply priority!
      status: 'closed',
    }).success,
    false,
  )

  assert.equal(adminFeedbackUpdateSchema.safeParse({ id: ADMIN }).success, false)
  assert.equal(adminFeedbackUpdateSchema.safeParse({ id: ADMIN, status: 'in_progress', priority: 'high' }).success, true)
})

test('feedback HTTP routes enforce auth, origin, size, validation, rate limits, and admin separation', async () => {
  const load = Module._load
  let currentUser = null
  let currentRole = 'tester'
  let rpcArgs = null
  let nextRpcResult = { ok: true, id: ADMIN, status: 'submitted', created_at: '2026-12-23T10:00:00Z' }
  const ownItems = [{ id: ADMIN, category: 'general_feedback', subject: 'Great lessons', status: 'submitted' }]
  let adminRpcResult = {
    summary: { total: 1, unresolved: 1, submitted: 1, in_review: 0, in_progress: 0, resolved: 0, closed: 0 },
    rows: [],
  }

  const userDb = {
    from(table) {
      assert.equal(table, 'platform_feedback')
      const state = { idFilter: null, columns: '' }
      return {
        select(cols) {
          state.columns = cols
          assert.ok(!cols.includes('priority') && !cols.includes('public_responded_by') && !cols.includes('notes'))
          return this
        },
        eq(col, val) {
          if (col === 'id') state.idFilter = val
          return this
        },
        order() { return this },
        limit: async () => ({ data: ownItems, error: null }),
        maybeSingle: async () => ({
          data: state.idFilter === ADMIN ? ownItems[0] : null,
          error: null,
        }),
      }
    },
    rpc: async (name, params) => {
      assert.equal(name, 'submit_platform_feedback')
      rpcArgs = params
      return { data: nextRpcResult, error: null }
    },
  }

  const serviceDb = {
    rpc: async (name, params) => {
      assert.equal(name, 'admin_feedback_workspace')
      rpcArgs = params
      return { data: adminRpcResult, error: null }
    },
  }

  try {
    Module._load = function (name, parent, ...rest) {
      if (name === '@/lib/supabase/server') {
        return {
          createClient: async () => ({
            auth: { getUser: async () => ({ data: { user: currentUser }, error: null }) },
            from(table) {
              if (table === 'profiles') {
                return {
                  select() { return this },
                  eq() { return this },
                  single: async () => ({ data: { role: currentRole }, error: null }),
                }
              }
              return userDb.from(table)
            },
            rpc: userDb.rpc,
          }),
        }
      }
      if (name === '@/lib/supabase/service') {
        return { createServiceClient: () => serviceDb }
      }
      return load.call(this, name, parent, ...rest)
    }

    for (const f of [
      '../src/lib/auth/api-auth.ts',
      '../src/app/api/feedback/route.ts',
      '../src/app/api/admin/feedback/route.ts',
    ]) {
      delete require.cache[require.resolve(f)]
    }

    const userRoute = require('../src/app/api/feedback/route.ts')
    const adminRoute = require('../src/app/api/admin/feedback/route.ts')

    const makeReq = (url, method, body, origin = 'http://localhost:3000', ua = 'Chrome/131.0 Windows') =>
      new Request(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'user-agent': ua,
          ...(origin ? { origin } : {}),
        },
        ...(body !== undefined ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}),
      })

    // Unauthenticated guests rejected
    assert.equal((await userRoute.GET(new Request('http://localhost:3000/api/feedback'))).status, 401)
    assert.equal(
      (
        await userRoute.POST(
          makeReq('http://localhost:3000/api/feedback', 'POST', {
            request_id: ADMIN,
            category: 'general_feedback',
            subject: 'Test subject',
            description: 'Valid description text',
          }),
        )
      ).status,
      401,
    )
    assert.equal((await adminRoute.GET(new Request('http://localhost:3000/api/admin/feedback'))).status, 401)

    // Authenticated tester
    currentUser = { id: STUDENT_A }
    currentRole = 'tester'

    assert.equal((await userRoute.POST(makeReq('http://localhost:3000/api/feedback', 'POST', 'x'.repeat(32769)))).status, 413)
    assert.equal((await userRoute.POST(makeReq('http://localhost:3000/api/feedback', 'POST', '{'))).status, 400)
    // Cross-origin rejected
    assert.equal(
      (
        await userRoute.POST(
          makeReq(
            'http://localhost:3000/api/feedback',
            'POST',
            { request_id: ADMIN, category: 'technical_issue', subject: 'Bug here', description: 'Detailed bug description.' },
            'https://evil.example',
          ),
        )
      ).status,
      403,
    )

    // Valid submission strips sensitive query params
    const okRes = await userRoute.POST(
      makeReq('http://localhost:3000/api/feedback', 'POST', {
        request_id: ADMIN,
        category: 'technical_issue',
        subject: 'Cannot open assessment',
        description: 'Page freezes after clicking submit.',
        page_reference: 'https://testcraft.example/en/academy?code=hidden#fragment',
        steps_to_reproduce: 'Open /en/lesson?code=hidden#token and submit',
        context: { page_path: '/en/academy/assessments/123?token=secret-jwt', locale: 'en' },
      }),
    )
    assert.equal(okRes.status, 201)
    assert.equal(rpcArgs.p_steps, 'Open /en/lesson and submit')
    assert.equal(rpcArgs.p_page_reference, '/en/academy')
    assert.equal(rpcArgs.p_context.page_path, '/en/academy/assessments/123')
    assert.equal(rpcArgs.p_context.browser, 'Chrome 131 · Windows')

    // Duplicate & Rate limit HTTP codes
    nextRpcResult = { error: 'duplicate' }
    assert.equal(
      (
        await userRoute.POST(
          makeReq('http://localhost:3000/api/feedback', 'POST', {
            request_id: STUDENT_A,
            category: 'technical_issue',
            subject: 'Cannot open assessment',
            description: 'Page freezes after clicking submit.',
          }),
        )
      ).status,
      409,
    )

    nextRpcResult = { error: 'rate_limited' }
    assert.equal(
      (
        await userRoute.POST(
          makeReq('http://localhost:3000/api/feedback', 'POST', {
            request_id: STUDENT_B,
            category: 'technical_issue',
            subject: 'Another issue report',
            description: 'Another detailed bug description.',
          }),
        )
      ).status,
      429,
    )

    // Own feedback vs other user's feedback
    assert.equal((await userRoute.GET(new Request('http://localhost:3000/api/feedback'))).status, 200)
    assert.equal((await userRoute.GET(new Request('http://localhost:3000/api/feedback?id=' + ADMIN))).status, 200)
    assert.equal((await userRoute.GET(new Request('http://localhost:3000/api/feedback?id=' + STUDENT_B))).status, 404)

    // Non-admin blocked from admin endpoints
    assert.equal((await adminRoute.GET(new Request('http://localhost:3000/api/admin/feedback'))).status, 403)
    assert.equal(
      (
        await adminRoute.PATCH(
          makeReq('http://localhost:3000/api/admin/feedback', 'PATCH', {
            id: ADMIN,
            status: 'resolved',
          }),
        )
      ).status,
      403,
    )

    // Admin allowed with valid origin and valid payload
    currentUser = { id: ADMIN }
    currentRole = 'admin'
    assert.equal((await adminRoute.GET(new Request('http://localhost:3000/api/admin/feedback?status=unresolved'))).status, 200)
    assert.equal(rpcArgs.p_action, 'list')
    assert.equal(rpcArgs.p_body.status, 'unresolved')

    adminRpcResult = { ok: true, item: { id: ADMIN, status: 'resolved', priority: 'high' }, notes: [], events: [] }
    const patchRes = await adminRoute.PATCH(
      makeReq('http://localhost:3000/api/admin/feedback', 'PATCH', {
        id: ADMIN,
        status: 'resolved',
        priority: 'high',
        public_response: 'Fixed in today update.',
        internal_note: 'Private debug details.',
      }),
    )
    assert.equal(patchRes.status, 200)
    assert.equal(rpcArgs.p_action, 'update')
    assert.equal(rpcArgs.p_body.public_response, 'Fixed in today update.')
    assert.equal(rpcArgs.p_body.internal_note, 'Private debug details.')
  } finally {
    Module._load = load
    for (const f of [
      '../src/lib/auth/api-auth.ts',
      '../src/app/api/feedback/route.ts',
      '../src/app/api/admin/feedback/route.ts',
    ]) {
      delete require.cache[require.resolve(f)]
    }
  }
})

test('platform_feedback SQL enforces RLS, rate limits, private notes isolation, audit history, and QA deletion compatibility', async () => {
  const pg = new PGlite()
  const exec = (file) => pg.exec(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
  const q = async (sql, args = []) => (await pg.query(sql, args)).rows
  const actor = async (id, role = 'authenticated') =>
    pg.exec("reset role; set role " + role + "; set request.jwt.claim.sub='" + id + "'")

  try {
    const migrations = fs
      .readdirSync('supabase/migrations')
      .filter((n) => Number(n.slice(0, 3)) >= 20 && n < '20261214090000_admin_workspace.sql')
      .sort()
      .map((n) => 'supabase/migrations/' + n)

    for (const file of [
      'tests/fixtures/database.sql',
      'tests/fixtures/curriculum-deletion-progress.sql',
      ...migrations,
      'tests/fixtures/student-perf.sql',
      'tests/fixtures/student-account.sql',
    ]) {
      await exec(file)
    }

    await pg.exec(
      "create type public.user_role as enum ('tester','admin'); alter table profiles alter role type public.user_role using role::public.user_role",
    )
    await exec('supabase/migrations/20261214090000_admin_workspace.sql')
    await exec('tests/fixtures/admin-access.sql')
    const challengeFixture = fs.readFileSync('tests/fixtures/student-challenge-hub.sql', 'utf8')
    await pg.exec(challengeFixture.slice(0, challengeFixture.indexOf('delete from public.challenge_attempts')))
    await pg.exec('alter table public.challenge_progress add column if not exists current_attempt_id uuid;')
    await pg.exec(`
      create schema if not exists storage;
      create table if not exists auth.identities(id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade, provider text not null);
      create table if not exists auth.sessions(id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade);
      create table if not exists auth.refresh_tokens(id bigserial primary key, user_id text);
      create table if not exists auth.flow_state(id uuid primary key default gen_random_uuid(), user_id uuid, linking_target_id uuid);
      create table if not exists auth.mfa_factors(id uuid primary key default gen_random_uuid(), user_id uuid not null);
      create table if not exists auth.mfa_challenges(id uuid primary key default gen_random_uuid(), factor_id uuid not null);
      create table if not exists auth.mfa_amr_claims(id uuid primary key default gen_random_uuid(), session_id uuid not null);
      create table if not exists auth.one_time_tokens(id uuid primary key default gen_random_uuid(), user_id uuid not null);
      alter table auth.users add column if not exists deleted_at timestamptz, add column if not exists is_sso_user boolean default false, add column if not exists created_at timestamptz default now();
      create table if not exists storage.buckets(id text primary key, owner uuid, owner_id text);
      create table if not exists storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid, owner_id text);
      create table if not exists storage.s3_multipart_uploads(id text primary key, owner_id text);
      create table if not exists storage.s3_multipart_uploads_parts(id text primary key, owner_id text);
      insert into auth.identities(user_id, provider) values ('${STUDENT_A}', 'email'), ('${STUDENT_B}', 'email');
    `)
    await exec('supabase/migrations/20261214120000_qa_accounts.sql')
    await exec('supabase/migrations/20261214153000_qa_lifecycle.sql')
    await exec('supabase/migrations/20261215143000_qa_oauth_and_reasons.sql')
    await exec('supabase/migrations/20261223180000_platform_feedback.sql')

    const curriculumBefore = (await q('select count(*)::int n from lessons'))[0].n
    await q("insert into public.bug_reports(user_id, title) values ($1, 'Student B educational bug exercise')", [STUDENT_B])
    const studentBReportsBefore = (await q('select count(*)::int n from public.bug_reports where user_id=$1', [STUDENT_B]))[0].n

    // 1. Anonymous user rejected
    await actor('', 'anon')
    await assert.rejects(q('select id from public.platform_feedback'), /permission denied/)
    await assert.rejects(
      q("select public.submit_platform_feedback(gen_random_uuid(),'general_feedback','Anon','Should fail here')"),
      /permission denied/,
    )

    // 2. Student A submits feedback + XSS string stored safely as text
    await actor(STUDENT_A, 'authenticated')
    const invalid = await q("select public.submit_platform_feedback(gen_random_uuid(),'technical_issue','short', $1) res", ['\n'.repeat(12)])
    assert.equal(invalid[0].res.error, 'invalid_input')
    const req1 = '10000000-0000-4000-8000-000000000001'
    const first = (
      await q(
        `select public.submit_platform_feedback(
          $1::uuid,
          'content_error',
          '<script>alert(1)</script> Typo in Lesson 2',
          'Arabic translation swaps expected and actual outcome.',
          '1. Open lesson 2\n2. Read section 3',
          'https://testcraft.example/ar/academy/lessons/2?code=hidden#private',
          '{"page_path":"/ar/academy/lessons/2?secret=1","locale":"ar","app_version":"0.1.0","browser":"Chrome 131 · Windows"}'::jsonb
        ) res`,
        [req1],
      )
    )[0].res
    assert.equal(first.ok, true)
    assert.equal(first.status, 'submitted')

    // 3. Idempotent retry with same request_id deduplicates without error
    const retry = (
      await q(
        `select public.submit_platform_feedback($1::uuid,'content_error','<script>alert(1)</script> Typo in Lesson 2','Arabic translation swaps expected and actual outcome.') res`,
        [req1],
      )
    )[0].res
    assert.equal(retry.id, first.id)
    assert.equal(retry.deduplicated, true)

    // 4. Different request_id with identical content within 10 min is rejected as duplicate
    const dup = (
      await q(
        `select public.submit_platform_feedback(gen_random_uuid(),'content_error','<script>alert(1)</script> Typo in Lesson 2','Arabic translation swaps expected and actual outcome.') res`,
      )
    )[0].res
    assert.equal(dup.error, 'duplicate')

    // 5. Rate limiting: 4 more distinct submissions succeed (total 5), 6th within hour fails with rate_limited
    for (let i = 2; i <= 5; i++) {
      const r = (
        await q(
          `select public.submit_platform_feedback(gen_random_uuid(),'feature_suggestion',$1,$2) res`,
          ['Suggestion number ' + i, 'Detailed unique feature suggestion body number ' + i],
        )
      )[0].res
      assert.equal(r.ok, true, 'submission ' + i)
    }
    const overLimit = (
      await q(
        `select public.submit_platform_feedback(gen_random_uuid(),'general_feedback','Sixth submission','Should hit hourly rate limit cleanly.') res`,
      )
    )[0].res
    assert.equal(overLimit.error, 'rate_limited')

    // 6. Student B submits 1 item and CANNOT see Student A's feedback, notes, events, or priority column
    await actor(STUDENT_B, 'authenticated')
    const bSub = (
      await q(
        `select public.submit_platform_feedback(gen_random_uuid(),'assessment_issue','Question 3 unclear','The question wording in module 1 assessment is ambiguous.') res`,
      )
    )[0].res
    assert.equal(bSub.ok, true)

    const bRows = await q('select id, user_id, category, subject, status, public_response from public.platform_feedback')
    assert.equal(bRows.length, 1)
    assert.equal(bRows[0].id, bSub.id)

    await assert.rejects(q('select priority from public.platform_feedback'), /permission denied/)
    await assert.rejects(q('select * from public.platform_feedback_notes'), /permission denied/)
    await assert.rejects(q('select * from public.platform_feedback_events'), /permission denied/)
    await assert.rejects(
      q("update public.platform_feedback set status='closed' where id=$1", [bSub.id]),
      /permission denied/,
    )
    await assert.rejects(
      q("select public.admin_feedback_workspace($1, 'summary', '{}'::jsonb)", [STUDENT_B]),
      /permission denied/,
    )

    // 7. Admin triage: summary, filters, status/priority change, public response, private internal note, audit history
    await pg.exec('reset role')
    assert.equal(
      (await q("select public.admin_feedback_workspace($1, 'summary', '{}'::jsonb) r", [STUDENT_A]))[0].r.error,
      'forbidden',
    )

    const listRes = (
      await q("select public.admin_feedback_workspace($1, 'list', $2::jsonb) r", [
        ADMIN,
        JSON.stringify({ category: 'content_error', status: 'unresolved', q: 'Typo in Lesson' }),
      ])
    )[0].r
    assert.equal(listRes.summary.total, 6)
    assert.equal(listRes.summary.unresolved, 6)
    assert.equal(listRes.rows.length, 1)
    assert.equal(listRes.rows[0].id, first.id)

    const updated = (
      await q("select public.admin_feedback_workspace($1, 'update', $2::jsonb) r", [
        ADMIN,
        JSON.stringify({
          id: first.id,
          status: 'resolved',
          priority: 'high',
          public_response: 'Thank you! We corrected Lesson 2 Arabic phrasing.',
          internal_note: 'Private QA review note: verified commit abc123.',
        }),
      ])
    )[0].r
    assert.equal(updated.ok, true)
    assert.equal(updated.item.status, 'resolved')
    assert.equal(updated.item.priority, 'high')
    assert.equal(updated.item.public_response, 'Thank you! We corrected Lesson 2 Arabic phrasing.')
    assert.equal(updated.item.page_reference, '/ar/academy/lessons/2')
    assert.equal(updated.item.context.page_path, '/ar/academy/lessons/2')
    assert.equal(updated.notes.length, 1)
    assert.equal(updated.notes[0].note, 'Private QA review note: verified commit abc123.')
    assert.deepEqual(
      updated.events.map((e) => e.event_type).sort(),
      ['internal_note_added', 'priority_changed', 'public_response_updated', 'status_changed', 'submitted'],
    )

    const filtered = await q("select public.admin_feedback_workspace($1, 'list', $2::jsonb) r", [
      ADMIN, JSON.stringify({ priority:'high', status:'resolved', date_from:'2020-01-01', date_to:'2099-01-01' }),
    ])
    assert.deepEqual(filtered[0].r.rows.map(row => row.id), [first.id])
    assert.equal(filtered[0].r.summary.unresolved, 5)
    await actor(ADMIN, 'authenticated')
    assert.deepEqual(await q('select id from public.platform_feedback'), [])
    await assert.rejects(q('select note from public.platform_feedback_notes'), /permission denied/)

    // 8. Student A sees updated status & public_response, NEVER internal note or priority
    await actor(STUDENT_A, 'authenticated')
    const aSeen = await q(
      'select id, status, public_response, public_responded_at from public.platform_feedback where id=$1',
      [first.id],
    )
    assert.equal(aSeen[0].status, 'resolved')
    assert.equal(aSeen[0].public_response, 'Thank you! We corrected Lesson 2 Arabic phrasing.')
    assert.ok(aSeen[0].public_responded_at)

    // Move the synthetic user's five records out of the hourly window and
    // add historical rows to test the independent rolling daily limit.
    await pg.exec('reset role')
    await q("update public.platform_feedback set created_at=now()-interval '2 hours' where user_id=$1", [STUDENT_A])
    await q(`insert into public.platform_feedback(user_id,category,subject,description,request_id,content_fingerprint,created_at)
      select $1, 'technical_issue','Earlier report', 'Historical QA record', gen_random_uuid(), i::text, now()-interval '8 hours'
      from generate_series(1,15) i`, [STUDENT_A])
    await actor(STUDENT_A, 'authenticated')
    const daily = await q("select public.submit_platform_feedback(gen_random_uuid(),'general_feedback','Daily limit','Another distinct report today.') res")
    assert.equal(daily[0].res.error, 'rate_limited')

    // 9. QA test-account deletion remains undisrupted when the test account has feedback + notes + events
    await pg.exec('reset role')
    const des = (
      await q("select public.qa_accounts($1, 'designate', $2, null, null, 'TEST') r", [ADMIN, STUDENT_A])
    )[0].r
    assert.equal(des.ok, true, JSON.stringify(des))

    const delPrev = (
      await q("select public.qa_accounts($1, 'preview', $2, 'delete') r", [ADMIN, STUDENT_A])
    )[0].r
    assert.ok(delPrev.ticket)

    const delRes = (
      await q("select public.qa_accounts($1, 'execute', $2, 'delete', $3, 'DELETE') r", [
        ADMIN,
        STUDENT_A,
        delPrev.ticket,
      ])
    )[0].r
    assert.equal(delRes.reserved, true)
    await q('delete from auth.users where id=$1', [STUDENT_A])
    const verified = (
      await q("select public.qa_accounts($1, 'verify', $2, 'delete', $3) r", [ADMIN, STUDENT_A, delPrev.ticket])
    )[0].r
    assert.equal(verified.ok, true, JSON.stringify(verified))

    // Student B's feedback, Student B's educational bug_reports, and curriculum lessons remain completely intact!
    assert.equal((await q('select count(*)::int n from public.platform_feedback'))[0].n, 1)
    assert.equal((await q('select count(*)::int n from public.lessons'))[0].n, curriculumBefore)
    assert.equal(
      (await q('select count(*)::int n from public.bug_reports where user_id=$1', [STUDENT_B]))[0].n,
      studentBReportsBefore,
    )
  } finally {
    await pg.close()
  }
})
