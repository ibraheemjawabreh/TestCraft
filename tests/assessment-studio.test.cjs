require('../scripts/register-ts.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { randomUUID } = require('node:crypto')
const { PGlite } = require('@electric-sql/pglite')
const Module = require('node:module')
const { taskSchema, publicTask, importSchema } = require('../src/lib/assessments/model.ts')
const { gradeTask } = require('../src/lib/assessments/grade.ts')
const actor = n => '00000000-0000-4000-8000-00000000000' + n
const bilingual = (en, ar) => ({ en, ar })
const opt = (en, ar) => ({ id: randomUUID(), text: bilingual(en, ar) })
const task = (kind, patch = {}) => ({
  id: randomUUID(), kind, prompt: bilingual('Identify the expected behavior.', 'حدّد السلوك المتوقّع.'),
  objective: bilingual('Read testing requirements', 'اقرأ متطلبات الاختبار'),
  explanation: bilingual('Use the specification.', 'استخدم المواصفات.'),
  rubric: bilingual('Award points for the evidence.', 'امنح نقاطًا للأدلة.'),
  points: 10, skill: 'verification', scenario: 'validation', difficulty: 'beginner', tags: ['QA'],
  options: [], targets: [], correct: [], partial: false, manual: false, check: null, ...patch,
})

test('assessment setup distinguishes a missing server key from an unavailable database RPC', async t => {
  const { assessmentCall } = require('../src/lib/assessments/data.ts')
  const { assessmentError } = require('../src/lib/assessments/copy.ts')
  const service = require('../src/lib/supabase/service.ts')
  const client = t.mock.method(service, 'createServiceClient', () => ({
    rpc: async () => ({ data: null, error: { code: 'PGRST202' } }),
  }))
  const names = ['NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']
  const saved = names.map(name => process.env[name])
  try {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://assessment.example.test'
    delete process.env.SUPABASE_SERVICE_ROLE_KEY
    const missingKey = await assessmentCall(actor(1), 'manage')
    assert.deepEqual(missingKey, { error: 'service-config-required' })
    assert.equal(client.mock.callCount(), 0)
    assert.match(assessmentError(missingKey.error, 'en', 'admin'), /SUPABASE_SERVICE_ROLE_KEY/)
    assert.doesNotMatch(assessmentError(missingKey.error, 'en'), /SUPABASE_SERVICE_ROLE_KEY/)

    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-only'
    const missingRpc = await assessmentCall(actor(1), 'manage')
    assert.deepEqual(missingRpc, { error: 'setup-required' })
    assert.equal(client.mock.callCount(), 1)
  } finally {
    names.forEach((name, index) => {
      if (saved[index] === undefined) delete process.env[name]
      else process.env[name] = saved[index]
    })
  }
})

test('all fifteen task editors share the validated deterministic or manual task contract', () => {
  const a = opt('A', 'أ'), b = opt('B', 'ب'), c = opt('C', 'ج'), d = opt('D', 'د')
  const options = [a, b], targets = [c, d]
  const tests = [
    ...['single', 'scenario', 'mistake'].map(kind => [task(kind, { options, correct: [a.id] }), a.id, 10, 'graded']),
    [task('multiple', { options, correct: [a.id, b.id], partial: true }), [a.id], 5, 'graded'],
    [task('boolean', { correct: ['false'] }), 'false', 10, 'graded'],
    [task('matching', { options, targets, correct: [d.id, c.id] }), [d.id, c.id], 10, 'graded'],
    [task('ordering', { options, correct: [b.id, a.id] }), [b.id, a.id], 10, 'graded'],
    [task('blank', { correct: ['Café QA', 'اختبار'] }), '  CAFE\u0301   qa ', 10, 'graded'],
    [task('categorization', { options, targets, correct: [c.id, c.id] }), [c.id, c.id], 10, 'graded'],
    ...['bug_report', 'test_cases', 'analysis', 'short'].map(kind => [task(kind, { manual: true }), 'Human review only.', null, 'pending']),
    [task('web', { check: 'blank-email' }), { input: '', status: 422, notes: '' }, 10, 'graded'],
    [task('api', { check: 'product-missing' }), { input: '55', status: 404, notes: '' }, 10, 'graded'],
  ]
  assert.equal(tests.length, 15)
  for (const [q, answer, points, state] of tests) {
    const parsed = taskSchema.parse(q)
    assert.equal(gradeTask(parsed, answer).points, points, q.kind)
    assert.equal(gradeTask(parsed, answer).state, state, q.kind)
    assert.equal(gradeTask(parsed, undefined).state, 'unanswered')
    for (const key of ['correct', 'rubric', 'check', 'explanation']) assert(!Object.hasOwn(publicTask(parsed), key))
  }
  assert.equal(gradeTask(tests[3][0], [a.id, a.id]).points, 0)
  assert.equal(gradeTask(tests[14][0], { input: '42', status: 404, notes: '' }).points, 0)
  assert.equal(gradeTask(task('web', { manual: true }), { input: '', status: 422, notes: 'The form rejected the input.' }).state, 'pending')
  assert(!taskSchema.safeParse({ ...tests[0][0], correct: [randomUUID()] }).success)
  assert(!taskSchema.safeParse({ ...tests[0][0], prompt: bilingual('Valid', '') }).success)
  assert(!taskSchema.safeParse(task('blank', { correct: [' Answer ', 'answer'] })).success)
  assert(importSchema.safeParse({ format: 'testcraft-assessment-v1', tasks: [tests[0][0]] }).success)
  assert(!importSchema.safeParse({ format: 'testcraft-curriculum-v1', tasks: [tests[0][0]] }).success)
})

test('studio HTTP, grading, manual review, revisions, registry and isolation on PostgreSQL', async t => {
  const db = new PGlite()
  let current = 1
  const asRole = (role, sql, args = [], sub = '') => db.transaction(async tx => {
    await tx.exec('set local role ' + role)
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [sub])
    return (await tx.query(sql, args)).rows
  })
  const call = async (person, action, id = null, body = {}) => (await asRole('service_role',
    'select public.assessment_studio($1,$2,$3,$4) data', [actor(person), action, id, JSON.stringify(body)]))[0].data
  const auth = require('../src/lib/auth/api-auth.ts')
  const original = Module._load
  let POST
  try {
    Module._load = function(name, parent, ...args) {
      if (name === 'next/cache') return { revalidateTag() {} }
      if (name === '@/lib/auth/api-auth') return { ...auth, apiUser: async (admin) => {
        if (!current) throw new auth.ApiError(401, 'Authentication required')
        if (admin && current !== 1) throw new auth.ApiError(403, 'Administrator required')
        return { user: { id: actor(current) } }
      } }
      if (name === '@/lib/assessments/data') return { assessmentCall: async (id, action, module, body) => {
        const result = await call(Number(id.slice(-1)), action, module, body)
        return result.error ? result : { data: result }
      } }
      return original.call(this, name, parent, ...args)
    }
    ;({ POST } = require('../src/app/api/assessments/route.ts'))
  } finally { Module._load = original }
  const send = async (body, origin = 'http://localhost') => {
    const response = await POST(new Request('http://localhost/api/assessments', {
      method: 'POST', headers: { origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }))
    return { status: response.status, body: await response.json() }
  }
  const ok = async request => {
    const response = await send(request)
    assert.equal(response.status, 200, JSON.stringify(response))
    return response.body
  }
  const legacy = async () => (await db.query(
    "select (select count(*) from challenges) challenges,(select count(*) from challenge_attempts) attempts,(select count(*) from bug_reports) reports,(select count(*) from xp_transactions) xp,(select count(*) from user_badges ub join badges b on b.id=ub.badge_id where b.badge_key in ('first_bug_report','first_approved_challenge','three_challenges_completed','perfect_bug_hunt','ten_valid_bug_reports')) badges"
  )).rows[0]
  try {
    const migrations = fs.readdirSync('supabase/migrations').filter(name => Number(name.slice(0, 3)) >= 20).sort()
    const migration = migrations.find(name => name.endsWith('_assessment_studio.sql'))
    assert(migration)
    for (const path of ['tests/fixtures/database.sql', 'tests/fixtures/curriculum-deletion-progress.sql',
      ...migrations.filter(name => name < migration).map(name => 'supabase/migrations/' + name), 'tests/fixtures/student-perf.sql',
      'tests/fixtures/student-account.sql', 'tests/fixtures/student-challenge-hub.sql']) {
      await db.exec(fs.readFileSync(path, 'utf8').replace(/^\uFEFF/u, ''))
    }
    // Current assessment access requires completing the module's own published lessons.
    for (const student of [2, 3]) await db.query("insert into lesson_progress(user_id,lesson_id,status,completed_at) select $1,id,'completed',now() from lessons where module_id=md5('module1-1')::uuid and is_published on conflict(user_id,lesson_id) do update set completed_at=excluded.completed_at,status='completed'", [actor(student)])
    const baseline = await legacy()
    await db.exec(fs.readFileSync('supabase/migrations/' + migration, 'utf8'))
    for (const later of migrations.filter(name => name > migration)) {
      await db.exec(fs.readFileSync('supabase/migrations/' + later, 'utf8'))
    }
    const modules = (await db.query("select id from learning_modules order by learning_path_id,sort_order")).rows
    const module = (await db.query("select md5('module1-1')::uuid id")).rows[0].id
    const other = (await db.query("select md5('module2-1')::uuid id")).rows[0].id
    assert.equal((await db.query('select count(*)::int n from module_assessments where published_version is null and draft->\'tasks\'=\'[]\'')).rows[0].n, modules.length)
    assert.deepEqual(await legacy(), baseline)

    const a = opt('Confirm status code', 'تحقق من رمز الحالة'), b = opt('Guess the result', 'خمّن النتيجة')
    const auto = task('single', { options: [a, b], correct: [a.id] })
    const second = task('boolean', { prompt: bilingual('Only expected behavior must be documented.', 'يجب توثيق السلوك المتوقع فقط.'), skill: 'reporting', scenario: 'coverage', correct: ['false'] })
    const manual = task('bug_report', { prompt: bilingual('Improve this report: it broke.', 'حسّن هذا التقرير: حدث خطأ.'), skill: 'report writing', scenario: 'checkout', manual: true })
    const draft = { title: bilingual('Testing assessment', 'تقييم الاختبار'), tasks: [auto, second, manual] }
    let studio = await call(1, 'manage', module)
    let version
    const save = (d, draft, fields = {}) => ({ action: 'save', module, draft, revision: d.revision, coverage: d.coverage,
      publish: true, token: '', approval: '', ...fields })
    const input = (version, request, answers) => ({ action: 'submit', module, version, request, answers })
    let first, firstRequest, secondAttempt
    await t.test('A — draft, preview, publish, grade, retry, and preserve exact historical attempts', async () => {
      assert.deepEqual(await call(2, 'load', module), { error: 'not-found' })
      assert.equal((await send(save(studio, { ...draft, tasks: [] }))).body.error, 'empty')
      assert.equal((await ok({ action: 'preview', module, draft })).warnings.length, 0)
      await ok(save(studio, draft, { publish: false }))
      studio = await call(1, 'manage', module)
      assert.equal(studio.revision, 1)
      version = (await ok(save(studio, draft))).version
      assert.equal(version, 1)
      current = 2
      const firstInput = input(version, randomUUID(), { [auto.id]: a.id, [second.id]: 'true', [manual.id]: 'Expected confirmation. Observed no message. Reproduce on checkout.' })
      firstRequest = firstInput
      first = (await ok(firstInput)).id
      assert.equal((await ok(firstInput)).id, first)
      secondAttempt = (await ok(input(version, randomUUID(), { [auto.id]: b.id, [second.id]: 'false', [manual.id]: 'Improved title, steps and evidence.' }))).id
      assert.notEqual(first, secondAttempt)
      const summary = (await call(2, 'overview')).find(row => row.module_id === module)
      assert.equal(summary.attempts, 2)
      assert.equal(summary.best, null)
      assert.equal(summary.latest.id, secondAttempt)
      assert.equal((await call(2, 'result', first)).attempt.earned, 10)
      assert.equal((await call(2, 'result', first)).attempt.pending, 1)
    })
    await t.test('B — latest manual submission, grades, reopen, correction and audit trail', async () => {
      current = 1
      const queue = await call(1, 'queue')
      assert.equal(queue.length, 1)
      assert.equal(queue[0].attempt_id, secondAttempt)
      assert.equal(queue[0].task.rubric.en, manual.rubric.en)
      const review = { action: 'review', attempt: secondAttempt, task: manual.id, revision: 0, points: 8, feedback: 'Reproducible and clear.' }
      await ok(review)
      assert.equal((await send(review)).status, 409)
      const graded = await call(2, 'result', secondAttempt)
      assert.equal(graded.attempt.earned, 18)
      assert.equal(graded.attempt.pending, 0)
      assert.equal(graded.outcomes.find(row => row.task_id === manual.id).feedback, review.feedback)
      assert.equal((await call(2, 'overview')).find(row => row.module_id === module).best, 60)
      assert.equal((await call(1, 'queue'))[0].attempt_id, first)
      await ok({ ...review, revision: 1, points: null, feedback: 'Reopening to reconsider the evidence.' })
      assert.equal((await call(2, 'result', secondAttempt)).attempt.pending, 1)
      await ok({ ...review, revision: 2, points: 9, feedback: 'Updated after reviewing the evidence.' })
      assert.equal((await call(1, 'admin_result', secondAttempt)).reviews.length, 3)
    })
    await t.test('C/D — curriculum changes and cross-module duplicate approval preserve snapshots', async () => {
      current = 1
      const before = await call(1, 'manage', module)
      await db.query("insert into lessons(learning_path_id,module_id,slug,title,title_en,title_ar,is_published,sort_order) values(md5('path1')::uuid,$1,'assessment-coverage','Extra QA topic','Extra QA topic','موضوع إضافي',false,0)", [module])
      assert.equal((await call(1, 'manage', module)).changed, true)
      const revised = { ...draft, tasks: [...draft.tasks, task('blank', { prompt: bilingual('Name the testing artifact.', 'اذكر وثيقة الاختبار.'), skill: 'documentation', scenario: 'plans', correct: ['Test plan'] })] }
      assert.equal((await send(save(before, revised))).body.error, 'coverage-changed')
      assert.equal((await ok(save(await call(1, 'manage', module), revised))).version, 2)
      current = 2
      assert.equal((await ok(firstRequest)).id, first)
      assert.equal((await send(input(1, randomUUID(), {}))).status, 409)
      current = 1
      const old = await call(2, 'result', first)
      assert.equal(old.attempt.version, 1)
      assert.equal(old.sheet.tasks.length, 3)
      assert.equal(old.attempt.earned, 10)
      const repeated = { ...draft, tasks: [{ ...auto, id: randomUUID(), prompt: bilingual(' IDENTIFY the expected behavior! ', 'حدّد السلوك المتوقع!') }] }
      const match = await ok({ action: 'preview', module: other, draft: repeated })
      assert(match.warnings.some(row => row.module_id === module && row.reason === 'normalized'))
      const otherState = await call(1, 'manage', other)
      const publish = save(otherState, repeated, { module: other })
      assert.equal((await send(publish)).status, 409)
      await ok({ ...publish, token: match.token, approval: 'Same skill in a harder follow-up case.' })
      const added = (await db.query("insert into learning_modules(learning_path_id,slug,title_en,title_ar,is_published,sort_order) values(md5('path1')::uuid,'new-assessment-module','New module','وحدة جديدة',false,99) returning id")).rows[0].id
      assert.equal((await call(1, 'manage', added)).draft.tasks.length, 0)
    })
    await t.test('E/F — independent students, admin-only grading, no keys or legacy writes', async () => {
      current = 3
      assert.equal((await call(3, 'result', first)).error, 'not-found')
      assert.equal((await call(3, 'admin_result', first)).error, 'forbidden')
      const otherAttempt = (await ok(input(2, randomUUID(), { [auto.id]: a.id }))).id
      assert.equal((await call(2, 'result', otherAttempt)).error, 'not-found')
      assert.equal((await send({ action: 'review', attempt: first, task: manual.id, revision: 0, points: 10, feedback: 'No' })).status, 403)
      assert.equal((await send({ ...input(2, randomUUID(), {}), points: 100 })).status, 400)
      assert.equal((await send(input(2, randomUUID(), {}), 'https://elsewhere.test')).status, 403)
      current = 0
      assert.equal((await send(input(2, randomUUID(), {}))).status, 401)
      await assert.rejects(() => asRole('authenticated', 'select draft from module_assessments', [], actor(2)), /permission denied/u)
      await assert.rejects(() => asRole('authenticated', 'select * from assessment_versions', [], actor(2)), /permission denied/u)
      await assert.rejects(() => asRole('authenticated', "select assessment_studio($1,'admin_result',$2)", [actor(1), first], actor(2)), /permission denied/u)
      assert.deepEqual(await legacy(), baseline)
      await assert.rejects(() => asRole('authenticated', 'select curriculum_start_challenge_attempt(id) from challenges limit 1', [], actor(2)), /Challenge unavailable/u)
      await db.query("update challenges set is_required=true where module_id=$1", [module])
      await db.query("update lessons set is_published=true where module_id=$1", [module])
      await db.query("insert into lesson_progress(user_id,lesson_id,status,completed_at) select $1,id,'completed',now() from lessons where module_id=$2 on conflict(user_id,lesson_id) do nothing", [actor(3), module])
      const next = await asRole('authenticated', "select curriculum_can_read_module(md5('module1-2')::uuid) available", [], actor(3))
      assert.equal(next[0].available, true)
      const end = await asRole('authenticated', "select curriculum_lesson_navigation(md5('lesson1-1-12')::uuid) data", [], actor(3))
      assert.equal(end[0].data.assessment, true)
      const earlier = await asRole('authenticated', "select curriculum_lesson_navigation(md5('lesson1-1-1')::uuid) data", [], actor(3))
      assert.equal(earlier[0].data.assessment, false)
    })
  } finally { await db.close() }
})

