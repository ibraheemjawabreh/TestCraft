require('../scripts/register-ts.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const client = require('../src/lib/supabase/server.ts')
const { completeLessonAndSync } = require('../src/lib/academy/services/ProgressService.ts')
const { readActivities } = require('../src/lib/academy/activities.ts')

test('a speculative read never substitutes for the verified identity', async t => {
  const { readForViewer } = require('../src/lib/auth/viewer.ts')
  const hint = '00000000-0000-4000-8000-000000000001'
  const token = 'fixture.' + Buffer.from(JSON.stringify({sub:hint})).toString('base64url') + '.fixture'
  let user = {id:'different'}
  t.mock.method(client, 'createClient', async () => ({auth:{
    getSession: async () => ({data:{session:{access_token:token}}}),
    getUser: async () => ({data:{user}}),
  }}))
  const calls = []
  const read = async id => { calls.push(id); return id }
  assert.equal(await readForViewer(read), 'different')
  assert.deepEqual(calls, [hint,'different'])
  user = null
  assert.equal(await readForViewer(read), null)
})

test('combined completion consumes authoritative navigation without a second RPC', async t => {
  const navigation = {completed:2,total:5,next:{id:'next',available:true}}
  const calls = []
  t.mock.method(client, 'createClient', async () => ({
    auth:{getUser:async () => ({data:{user:{id:'student'}}})},
    rpc:async name => { calls.push(name); return {data:{moduleCompleted:false,navigation}} },
  }))
  const saved = await completeLessonAndSync('student','lesson')
  assert.deepEqual(await saved.data.navigation,navigation)
  assert.deepEqual(calls,['curriculum_complete_lesson'])
})

test('completion verifies identity, saves once and reads only fresh navigation', async (t) => {
  const calls = []
  const db = {
    auth: { getUser: async () => ({ data: { user: { id: 'student' } } }) },
    rpc: async (name, args) => {
      calls.push([name, args.p_lesson])
      if (name === 'curriculum_complete_lesson') return { data: { moduleCompleted: false } }
      return { data: { completed: 3, total: 8, next: { id: 'next', available: false } } }
    },
  }
  t.mock.method(client, 'createClient', async () => db)
  assert.equal((await completeLessonAndSync('other', 'lesson')).error, 'Unauthorized')
  assert.deepEqual(calls, [])
  const result = await completeLessonAndSync('student', 'lesson')
  assert.deepEqual(calls, [
    ['curriculum_complete_lesson', 'lesson'],
    ['curriculum_lesson_navigation', 'lesson'],
  ])
  assert.deepEqual(await result.data.navigation, {
    completed: 3,
    total: 8,
    next: { id: 'next', available: false },
  })
  db.rpc = async (name) => {
    if (name === 'curriculum_complete_lesson') return { data: { moduleCompleted: true } }
    throw Error('navigation offline')
  }
  const saved = await completeLessonAndSync('student', 'lesson')
  assert.equal(saved.error, null)
  assert.equal(await saved.data.navigation, null)
  db.rpc = async () => ({ error: { message: 'locked' } })
  assert.equal((await completeLessonAndSync('student', 'lesson')).data, null)
})

test('a slow counter cannot delay confirmation of a committed lesson', async (t) => {
  let finish
  const pending = new Promise((resolve) => { finish = resolve })
  t.mock.method(client, 'createClient', async () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'student' } } }) },
    rpc: (name) => name === 'curriculum_complete_lesson'
      ? Promise.resolve({ data: { moduleCompleted: false } })
      : pending,
  }))
  const saved = await completeLessonAndSync('student', 'lesson')
  assert.equal(saved.error, null)
  assert.equal(saved.data.moduleCompleted, false)
  finish({ data: { completed: 1, total: 2, next: null } })
  assert.deepEqual(await saved.data.navigation, { completed: 1, total: 2, next: null })
})

test('exercise reads exclude assessment tasks and scope attempts to this learner', async () => {
  const db = { rpc: async () => ({ data: [{ id: 'exam', module_assessment: true }] }) }
  assert.deepEqual(await readActivities(db, 'lesson', 'student'), { activities: [], attempts: [] })
  const calls = []
  db.rpc = async () => ({ data: [{ id: 'exam', module_assessment: true }, { id: 'practice' }] })
  db.from = (table) => ({
    select() {
      assert.equal(table, 'activity_attempts')
      return this
    },
    eq(...args) {
      calls.push(args)
      return this
    },
    in(...args) {
      calls.push(args)
      return this
    },
    order() {
      return { data: [{ id: 'mine' }] }
    },
  })
  assert.deepEqual(await readActivities(db, 'lesson', 'student'), {
    activities: [{ id: 'practice' }],
    attempts: [{ id: 'mine' }],
  })
  assert.deepEqual(calls, [
    ['user_id', 'student'],
    ['activity_id', ['practice']],
  ])
})
