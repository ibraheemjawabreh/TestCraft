const { owner, register, admin, randomUUID, client, anon } = require('./register.cjs')
const { sql } = require('./local.cjs')
const assert = require('node:assert/strict')
require('../scripts/register-ts.cjs')
const { gradeTask } = require('../src/lib/assessments/grade.ts')
const pair = (value) => ({ en: value, ar: 'عربي ' + value })
const task = (extra = {}) => ({
  id: randomUUID(),
  kind: 'boolean',
  prompt: pair('Validate the current response'),
  objective: pair('Check the requirement'),
  explanation: pair('Use the documented expectation'),
  rubric: pair('Private reference for grading'),
  points: 99,
  skill: 'status-validation',
  scenario: 'phase51',
  difficulty: 'beginner',
  tags: [],
  options: [],
  targets: [],
  correct: ['true'],
  partial: false,
  manual: false,
  check: null,
  ...extra,
})
async function main() {
  const o = await owner(),
    password = randomUUID() + 'Aa!',
    email = 'qa-' + randomUUID() + '@example.test'
  const { db, id } = await register(email, password)
  const mod = sql("select md5('module2-1')::uuid")
  const lessons = sql(
    "select id from lessons where module_id='" + mod + "' and is_published order by sort_order",
  ).split(/\s+/)
  const rpc = async (c, n, args = {}) => {
    const { data, error } = await c.rpc(n, args)
    if (error) throw Error(n + ': ' + error.message)
    return data
  }
  const studio = (p_actor, p_action, p_id = mod, p_body = {}) =>
    rpc(admin, 'assessment_studio', { p_actor, p_action, p_id, p_body })
  const qa = (p_action, params = {}) =>
    rpc(admin, 'qa_accounts', { p_actor: o.id, p_action, p_target: id, p_operation: 'reset', ...params })
  const snapshot = () => rpc(db, 'curriculum_learner_snapshot')
  const complete = (p_lesson) => rpc(db, 'curriculum_complete_lesson', { p_lesson })
  const fresh = async () => {
    const s = await snapshot()
    assert.equal(s.completed, 0)
    assert.equal(s.submissions, 0)
    assert.equal(await rpc(db, 'curriculum_can_read_lesson', { p_lesson: lessons[0] }), true)
    assert.equal((await studio(id, 'load')).error, 'not-found')
  }
  assert.equal(sql("select role from profiles where id='" + id + "'"), 'tester')
  let state = await studio(o.id, 'manage')
  if (!sql("select published_version from module_assessments where module_id='" + mod + "'")) {
    const draft = {
      title: pair('QA assessment'),
      tasks: [
        task(),
        task({
          kind: 'short',
          prompt: pair('Explain the observation'),
          points: 1,
          manual: true,
          correct: [],
        }),
      ],
    }
    const result = await studio(o.id, 'save', mod, {
      draft,
      revision: state.revision,
      coverage: state.coverage,
      publish: true,
      token: '',
      approval: '',
    })
    assert.equal(result.version, 1, JSON.stringify(result).slice(0, 250))
  }
  const fingerprint = () =>
    sql(
      "select md5(string_agg(to_jsonb(v)::text,'' order by assessment_id,version)) from assessment_versions v",
    )
  const before = fingerprint()
  await fresh()
  assert.equal((await qa('designate', { p_confirmation: 'TEST ' + id })).ok, true)
  assert.equal(lessons.length, 12)
  for (const lesson of lessons) await complete(lesson)
  assert.equal((await snapshot()).completed, 12)
  const loaded = await studio(id, 'load')
  assert(loaded.version)
  const { tasks } = loaded.sheet
  const outcomes = tasks.map((q) =>
    gradeTask(q, q.manual ? 'Describe the observed evidence and expected result.' : 'true'),
  )
  const attempt = await studio(id, 'submit', mod, {
    version: loaded.version,
    request: randomUUID(),
    outcomes,
  })
  const pending = await studio(id, 'result', attempt.id)
  assert.equal(pending.attempt.pending, 1)
  assert.equal(pending.attempt.earned, 99)
  assert(
    (
      await studio(o.id, 'review', attempt.id, {
        task: tasks[1].id,
        revision: 0,
        points: 1,
        feedback: 'Verified.',
      })
    ).ok,
  )
  assert((await snapshot()).achievements.find((b) => b.key === 'perfect_score').earned_at)
  const records = await qa('records')
  assert.equal(records.lessons.length, 12)
  assert.equal(records.attempts[0].score, 100)
  const preview = await qa('preview')
  assert.equal(preview.counts.completed_lessons, 12)
  assert.equal((await qa('execute', { p_ticket: preview.ticket, p_confirmation: 'RESET' })).ok, true)
  await fresh()
  const login = await client(anon).auth.signInWithPassword({ email, password })
  assert.equal(login.data.user?.id, id)
  await complete(lessons[0])
  assert.equal((await snapshot()).completed, 1)
  assert.equal(fingerprint(), before)
  const history = (await qa('list')).history.find((e) => e.target === id && e.action === 'qa-execute-reset')
  assert.equal(history.record_counts.completed_lessons, 12)
  assert.equal(history.actor, o.id)
  console.log(
    'PASS fresh profile, 12 lessons, grading, review, achievements, reset, locked assessment, repeat lesson, password and audit',
  )
}
main().catch((e) => {
  console.error(
    e.message.slice(0, 350),
    e.stack.split('\n').find((l) => l.includes('journey.cjs')),
  )
  process.exitCode = 1
})
