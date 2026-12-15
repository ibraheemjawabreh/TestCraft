require('../scripts/register-ts.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const Module = require('node:module')
const { randomUUID } = require('node:crypto')
const { PGlite } = require('@electric-sql/pglite')

const migration = '20261210194519_assessment_registry_lifecycle.sql'
const actor = n => '00000000-0000-4000-8000-00000000000' + n
const pair = value => ({ en: value, ar: 'عربي ' + value })
const question = index => ({
  id: randomUUID(), kind: 'boolean', prompt: pair('Module 04 verification task ' + index),
  objective: pair('Verify objective ' + index), explanation: pair('Expected behavior ' + index),
  rubric: pair('Review the evidence'), points: 10, skill: 'skill-' + index, scenario: 'scenario-' + index,
  difficulty: 'beginner', tags: [], options: [], targets: [], correct: ['true'], partial: false, manual: false, check: null,
})

test('registry follows saved drafts, active publication and safe withdrawal', async t => {
  const db = new PGlite()
  let current = 1
  const asRole = (role, sql, args = []) => db.transaction(async tx => {
    await tx.exec('set local role ' + role)
    return (await tx.query(sql, args)).rows
  })
  const call = async (person, action, id = null, body = {}) => (await asRole('service_role',
    'select public.assessment_studio($1,$2,$3,$4) result', [actor(person), action, id, JSON.stringify(body)]))[0].result
  const auth = require('../src/lib/auth/api-auth.ts')
  const original = Module._load
  let POST
  try {
    Module._load = function(name, parent, ...args) {
      if (name === 'next/cache') return { revalidateTag() {} }
      if (name === '@/lib/auth/api-auth') return { ...auth, apiUser: async admin => {
        if (!current) throw new auth.ApiError(401, 'Authentication required')
        if (admin && current !== 1) throw new auth.ApiError(403, 'Administrator required')
        return { user: { id: actor(current) } }
      } }
      if (name === '@/lib/assessments/data') return { assessmentCall: async (userId, action, moduleId, body) => {
        const result = await call(Number(userId.slice(-1)), action, moduleId, body)
        return result.error ? result : { data: result }
      } }
      return original.call(this, name, parent, ...args)
    }
    const route = require.resolve('../src/app/api/assessments/route.ts')
    delete require.cache[route]
    ;({ POST } = require(route))
  } finally { Module._load = original }
  async function send(body, origin = 'http://localhost') {
    const response = await POST(new Request('http://localhost/api/assessments', {
      method: 'POST', headers: { origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }))
    return { status: response.status, body: await response.json() }
  }
  async function ok(body) {
    const result = await send(body)
    assert.equal(result.status, 200, JSON.stringify(result))
    return result.body
  }
  const draft = { title: pair('Module assessment'), tasks: Array.from({ length: 5 }, (_, i) => question(i)) }
  let module04, module05
  const manage = module => call(1, 'manage', module)
  const preview = (module, sheet = draft) => call(1, 'preview', module, { draft: sheet })
  async function save(module, sheet, publish = false, extra = {}) {
    const state = await manage(module)
    return ok({ action: 'save', module, draft: sheet, revision: state.revision, publish, coverage: state.coverage,
      token: '', approval: '', ...extra })
  }
  const withdrawal = state => ({
    action: 'withdraw', module: module05, revision: state.revision, version: state.version,
    reason: 'Module 04 questions were published under Module 05 by mistake.',
  })
  const preserved = async () => {
    const result = {}
    for (const table of ['assessment_versions', 'assessment_attempts', 'assessment_outcomes', 'assessment_review_events',
      'lesson_progress', 'challenge_attempts', 'bug_reports', 'xp_transactions', 'user_badges']) {
      result[table] = (await db.query('select to_jsonb(t) row from public.' + table + ' t order by to_jsonb(t)::text')).rows
    }
    return result
  }
  try {
    for (const file of ['tests/fixtures/database.sql', 'tests/fixtures/curriculum-deletion-progress.sql',
      ...fs.readdirSync('supabase/migrations').filter(name => Number(name.slice(0, 3)) >= 20 && name < migration)
        .sort().map(name => 'supabase/migrations/' + name),
      'tests/fixtures/student-perf.sql', 'tests/fixtures/student-account.sql', 'tests/fixtures/student-challenge-hub.sql']) {
      await db.exec(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/u, ''))
    }
    module04 = (await db.query("select md5('module1-1')::uuid id")).rows[0].id
    module05 = (await db.query("select md5('module2-1')::uuid id")).rows[0].id
    const empty = { ...draft, tasks: [] }
    await t.test('reproduces five exact matches after deleting and saving all draft tasks', async () => {
      assert.equal((await save(module05, draft, true)).version, 1)
      await save(module05, empty)
      const saved = await manage(module05)
      assert.equal(saved.draft.tasks.length, 0)
      assert.equal(saved.version, 1)
      assert.equal(saved.attempts, 0)
      const warnings = (await preview(module04)).warnings
      assert.equal(warnings.length, 5)
      assert(warnings.every(match => match.reason === 'exact' && match.module_id === module05))
    })
    await db.exec(fs.readFileSync('supabase/migrations/' + migration, 'utf8'))
    await t.test('published questions remain conflicts until an administrator withdraws the active version', async () => {
      const warnings = (await preview(module04)).warnings
      assert.equal(warnings.length, 5)
      assert(warnings.every(match => match.source === 'published' && match.version === 1 && match.matching_task_id))
      const state = await manage(module04)
      const conflict = await send({ action: 'save', module: module04, draft, revision: state.revision,
        coverage: state.coverage, publish: true, token: '', approval: '' })
      assert.equal(conflict.status, 409)
      assert.equal(conflict.body.error, 'duplicates')
      const before = await preserved()
      await ok(withdrawal(await manage(module05)))
      const after = await manage(module05)
      assert.equal(after.version, null)
      assert.equal(after.withdrawal.version, 1)
      assert.deepEqual(after.draft.tasks, [])
      assert.deepEqual(await preserved(), before)
      assert.deepEqual((await preview(module04)).warnings, [])
      assert.equal((await save(module04, draft, true)).version, 1)
      assert.equal((await call(2, 'load', module04)).version, 1)
    })
    await t.test('deleted saved draft questions and superseded versions leave the active registry', async () => {
      const fresh = { title: pair('Replacement'), tasks: [question('entirely-different-topic')] }
      await save(module04, fresh, true)
      assert.deepEqual((await preview(module05)).warnings, [])
      const reservation = { ...draft, tasks: [{ ...question('draft-reservation'), manual: true, kind: 'short', correct: [] }] }
      await save(module05, reservation)
      assert.equal((await preview(module04, reservation)).warnings[0].source, 'draft')
      await save(module05, empty)
      assert.deepEqual((await preview(module04, reservation)).warnings, [])
      const archiveSource = await db.query("select md5('module3-1')::uuid id")
      const archived = archiveSource.rows[0].id
      await save(archived, reservation, true)
      assert.equal((await preview(module05, reservation)).warnings.length, 1)
      await db.query('update learning_modules set archived_at=now() where id=$1', [archived])
      assert.deepEqual((await preview(module05, reservation)).warnings, [])
    })
    await t.test('republishing after withdrawal uses a new version and retains grades and pending reviews', async () => {
      const sheet = { ...draft, tasks: [question('preserve-results'), {
        ...question('manual-review-history'), kind: 'short', manual: true, correct: [],
      }] }
      assert.equal((await save(module05, sheet, true)).version, 2)
      current = 2
      const request = { action: 'submit', module: module05, version: 2, request: randomUUID(), answers: {
        [sheet.tasks[0].id]: 'true', [sheet.tasks[1].id]: 'Explain the evidence and the expected result.',
      } }
      const { id: attempt } = await ok(request)
      current = 1
      await ok({ action: 'review', attempt, task: sheet.tasks[1].id, revision: 0, points: 8, feedback: 'Verified evidence.' })
      current = 3
      const { id: pendingAttempt } = await ok({ ...request, request: randomUUID() })
      current = 1
      const before = await preserved()
      const stale = withdrawal(await manage(module05))
      await ok(stale)
      assert.deepEqual(await preserved(), before)
      assert.equal((await send(stale)).status, 409)
      assert.equal((await call(2, 'load', module05)).error, 'not-found')
      assert.equal((await call(2, 'result', attempt)).attempt.earned, 18)
      assert.equal((await call(3, 'result', attempt)).error, 'not-found')
      assert.equal((await call(3, 'result', pendingAttempt)).attempt.pending, 1)
      assert((await call(1, 'queue')).some(row => row.attempt_id === pendingAttempt))
      await ok({ action: 'review', attempt: pendingAttempt, task: sheet.tasks[1].id, revision: 0, points: 7, feedback: 'Reviewed after withdrawal.' })
      assert.equal((await call(3, 'result', pendingAttempt)).attempt.earned, 17)
      const overview = (await call(2, 'overview')).find(row => row.module_id === module05)
      assert.equal(overview.available, false)
      assert.equal(overview.latest.id, attempt)
      // Withdrawal preserves a draft author's reservation until that draft is cleared and saved.
      assert.equal((await preview(module04, sheet)).warnings.length, 2)
      await save(module05, empty)
      assert.deepEqual((await preview(module04, sheet)).warnings, [])
      assert.equal((await save(module05, sheet, true)).version, 3)
      const historical = await call(2, 'result', attempt)
      assert.equal(historical.attempt.version, 2)
      assert.equal(historical.attempt.earned, 18)
      current = 2
      assert.equal((await ok(request)).id, attempt)
      current = 1
      assert.equal((await call(1, 'admin_result', attempt)).reviews.length, 1)
    })
    await t.test('withdrawal rejects unauthorized, stale and malformed requests and records its reason', async () => {
      const state = await manage(module05)
      const input = withdrawal(state)
      current = 3
      assert.equal((await send(input)).status, 403)
      assert.equal((await call(3, 'withdraw', module05, input)).error, 'forbidden')
      current = 0
      assert.equal((await send(input)).status, 401)
      current = 1
      assert.equal((await send(input, 'https://foreign.example')).status, 403)
      assert.equal((await send({ ...input, reason: '   ' })).status, 400)
      assert.equal((await send({ ...input, revision: input.revision - 1 })).status, 409)
      assert.equal((await send({ ...input, version: input.version - 1 })).status, 409)
      assert.equal((await send({ ...input, user_id: actor(3) })).status, 400)
      await assert.rejects(() => asRole('authenticated', 'select * from public.assessment_withdrawals'), /permission denied/u)
      await assert.rejects(() => asRole('authenticated', "select public.assessment_studio($1,'withdraw',$2,$3)",
        [actor(1), module05, JSON.stringify(input)]), /permission denied/u)
      assert.equal((await db.query("select count(*)::int n from assessment_withdrawals where reason=$1", [input.reason])).rows[0].n, 2)
    })
    await t.test('registry token invalidates when withdrawal changes active matches', async () => {
      const source = (await manage(module05)).draft
      const previewed = await preview(module04, source)
      assert(previewed.warnings.length > 0)
      await ok(withdrawal(await manage(module05)))
      await save(module05, empty)
      const changed = await preview(module04, source)
      assert.deepEqual(changed.warnings, [])
      assert.notEqual(previewed.token, changed.token)
    })
  } finally { await db.close() }
})
