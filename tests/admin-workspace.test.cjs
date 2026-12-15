const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')
const uid = (n) => '00000000-0000-4000-8000-00000000000' + n
test('Admin workspace in isolated PostgreSQL', async (t) => {
  const pg = new PGlite()
  const exec = (file) => pg.exec(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
  const call = async (rpc, actor, action, body = {}) =>
    (await pg.query('select public.' + rpc + '($1,$2,$3) r', [uid(actor), action, JSON.stringify(body)])).rows[0].r
  const read = (view, body = {}, actor = 1) => call('admin_workspace', actor, view, body)
  const act = (actor, a, b) => call('admin_access', actor, a, b)
  try {
    for (const file of [
      'tests/fixtures/database.sql',
      'tests/fixtures/curriculum-deletion-progress.sql',
      ...fs
        .readdirSync('supabase/migrations')
        .filter((n) => Number(n.slice(0, 3)) >= 20 && n < '20261214090000_admin_workspace.sql')
        .sort()
        .map((n) => 'supabase/migrations/' + n),
      'tests/fixtures/student-perf.sql',
      'tests/fixtures/student-account.sql',
    ])
      await exec(file)
    const digest = async () =>
      Promise.all(
        [
          'profiles',
          'user_badges',
          'lessons',
          'lesson_progress',
          'assessment_versions',
          'assessment_attempts',
          'xp_transactions',
          'bug_reports',
        ].map(
          async (table) =>
            (
              await pg.query(
                "select md5(string_agg(row_to_json(r)::text,'' order by row_to_json(r)::text)) h from " +
                  table +
                  ' r',
              )
            ).rows[0].h,
        ),
      )
    await pg.exec(
      "create type public.user_role as enum ('tester','admin'); alter table profiles alter role type public.user_role using role::public.user_role",
    )
    const before = await digest()
    await exec('supabase/migrations/20261214090000_admin_workspace.sql')
    assert.deepEqual(await digest(), before)
    await exec('tests/fixtures/admin-access.sql')
    await t.test('single bootstrap, filtered directory, direct permissions', async () => {
      await assert.rejects(pg.exec("select tc_admin.bootstrap('" + uid(1) + "')"), /Already/)
      assert.equal((await read('users', { q: 'fixture2@' })).rows[0].id, uid(2))
      assert.equal((await read('users', { role: 'admin' })).rows[0].role, 'owner')
      assert.equal((await read('users', {}, 2)).error, 'forbidden')
      assert.equal((await act(2, 'promote', { id: uid(2) })).error, 'forbidden')
      await pg.exec("set role authenticated;set request.jwt.claim.sub='" + uid(1) + "'")
      await assert.rejects(
        pg.exec("update profiles set role='tester' where id='" + uid(1) + "'"),
        /permission denied|owner workflow/,
      )
      await assert.rejects(read('users'), /permission denied/)
      await assert.rejects(act(1, 'promote', { id: uid(2) }), /permission denied/)
      await pg.exec('reset role')
    })
    await t.test(
      'promotion and revocation preserve accounts and history, stale permissions rejected',
      async () => {
        assert.equal((await act(1, 'promote', { id: uid(2) })).ok, true)
        assert.equal((await act(1, 'promote', { id: uid(2) })).error, 'conflict')
        assert.equal((await read('users', {}, 2)).owner, false)
        assert.equal((await act(2, 'promote', { id: uid(3) })).error, 'forbidden')
        assert.equal((await act(1, 'revoke', { id: uid(1) })).error, 'protected')
        assert.equal((await act(1, 'revoke', { id: uid(2) })).ok, true)
        assert.equal((await read('reviews', {}, 2)).error, 'forbidden')
        assert.deepEqual(await digest(), before)
        assert.equal(
          (
            await pg.query(
              "select * from tc_admin.events where action='revoke' and previous_role='admin' and next_role='tester' and outcome='ok'",
            )
          ).rows.length,
          1,
        )
      },
    )
    await t.test('invited UUID, email, expiry, revocation, duplicate and replay', async () => {
      assert.equal((await act(1, 'invite', { email: 'fixture2@example.test' })).error, 'existing')
      for (const n of [4, 5, 6]) {
        const email = 'new' + n + '@example.test'
        const { id } = await act(1, 'invite', { email })
        assert.equal((await act(1, 'invite', { email })).error, 'duplicate')
        await pg.query(
          'insert into auth.users(id,email,email_confirmed_at,invited_at) values ($1,$2,null,now())',
          [uid(n), email],
        )
        assert.equal((await act(1, 'sent', { id, recipient: uid(n) })).ok, true)
        assert.equal((await act(n, 'accept', { id })).error, 'invalid')
        await pg.query('update auth.users set email_confirmed_at=now() where id=$1', [uid(n)])
        assert.equal((await act(3, 'accept', { id })).error, 'invalid')
        if (n === 4) await act(1, 'cancel', { id })
        if (n === 5)
          await pg.query("update tc_admin.invites set expires_at=now()-interval '1 day' where id=$1", [id])
        const result = await act(n, 'accept', { id })
        assert.equal(result.error, n === 4 ? 'invalid' : n === 5 ? 'expired' : undefined)
        assert.ok((await act(n, 'accept', { id })).error)
        assert.equal((await read('users', { id: uid(n) })).rows[0].role, n === 6 ? 'admin' : 'tester')
      }
    })
    await t.test('resend replaces the prior offer and a changed email cannot activate access', async () => {
      const email = 'resend@example.test'
      const first = await act(1, 'invite', { email })
      await pg.query('insert into auth.users(id,email,email_confirmed_at,invited_at) values ($1,$2,null,now())',[uid(7),email])
      await act(1,'sent',{id:first.id,recipient:uid(7)})
      const second = await act(1,'resend',{id:first.id})
      assert.notEqual(second.id,first.id)
      assert.equal((await act(1,'sent',{id:second.id,recipient:uid(7)})).ok,true)
      await pg.query("update auth.users set email='other@example.test',email_confirmed_at=now() where id=$1",[uid(7)])
      for(const id of [first.id,second.id]) assert.equal((await act(7,'accept',{id})).error,'invalid')
      assert.equal((await read('users',{id:uid(7)})).rows[0].role,'tester')
      assert.equal((await read('invitations',{},6)).error,'forbidden')
      assert.equal((await read('dashboard',{},6)).invites,null)
    })
    await t.test('empty submissions, draft, versioned retakes, pending and finalized metrics', async () => {
      const d = await read('dashboard')
      assert.equal(d.attempts, 0)
      assert.equal(d.paths.length, 4)
      assert.equal((await read('achievements')).definitions.filter((b) => !b.archived).length, 10)
      assert.deepEqual((await read('reviews')).rows, [])
      await pg.exec(`update module_assessments set draft='{"tasks":[{}]}' where module_id=md5('module1-1')::uuid;
  insert into assessment_versions(assessment_id,version,context,sheet,coverage) select id,1,'{"path":{"en":"Path"},"module":{"en":"Test"}}','{"title":{"en":"Quiz"},"tasks":[]}','test' from module_assessments where module_id=md5('module1-1')::uuid;
  update module_assessments set published_version=1 where module_id=md5('module1-1')::uuid;
  insert into assessment_attempts(assessment_id,version,user_id,request_id,total,earned,pending) select id,1,'${uid(2)}',gen_random_uuid(),20,10,i from module_assessments cross join generate_series(0,1) i where published_version=1;
  insert into assessment_outcomes(attempt_id,task_id,max_points,manual,state) select id,gen_random_uuid(),10,true,'pending' from assessment_attempts where pending=1;`)
      const a = await read('dashboard')
      assert.deepEqual(
        [a.attempts, a.participants, a.assessed, a.participation, a.pending, a.finalized, a.recent[0].best],
        [2, 1, 1, 1, 1, 1, 50],
      )
      assert.equal(a.paths[0].modules[0].changed, true)
      assert.equal((await read('reviews', { path: 'Path', assessment: 'quiz', module: 'Test' })).rows.length, 1)
      assert.equal((await read('reviews', { status: 'graded' })).rows.length, 0)
      assert.equal((await read('users', { id: uid(2) })).recent.length, 2)
    })
    await t.test('stable pagination and all-empty dashboard', async () => {
      await pg.exec("insert into auth.users(id,email) select gen_random_uuid(),'test'||i||'@example.test' from generate_series(1,25) i")
      const first=(await read('users',{q:'test',sort:'name'})).rows.slice(0,20)
      const next=(await read('users',{q:'test',sort:'name',page:'1'})).rows
      assert.equal(first.length,20)
      assert.ok(next.length && next.every(r=>!first.some(a=>a.id===r.id)))
      await pg.exec("update learning_paths set archived_at=now()")
      assert.deepEqual((await read('dashboard')).paths,[])
    })
  } finally {
    await pg.close()
  }
})
