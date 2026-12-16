const assert = require('node:assert/strict')
const { sql } = require('./local.cjs')
const { register, owner, admin, randomUUID } = require('./register.cjs')
const seed = (id) =>
  sql(`
begin;
insert into lesson_activities(module_id,lesson_id,slug,version,body,is_published)
select module_id,id,'qa-check',1,'{}',true from lessons where id=md5('lesson1-1-1')::uuid on conflict do nothing;
insert into activity_attempts(activity_id,user_id,request_id,response,status,feedback)
select id,'${id}',gen_random_uuid(),'{}','graded','{}' from lesson_activities where slug='qa-check' limit 1;
insert into challenge_attempts(user_id,challenge_id,status,is_passed) select '${id}',id,'submitted',false from challenges limit 1;
insert into challenge_progress(user_id,challenge_id,status,current_attempt_id) select user_id,challenge_id,'submitted',id from challenge_attempts where user_id='${id}';
insert into bug_reports(user_id,challenge_id,attempt_id,title) select user_id,challenge_id,id,'QA' from challenge_attempts where user_id='${id}';
insert into ai_evaluations(report_id) select id from bug_reports where user_id='${id}';
insert into lesson_progress(user_id,lesson_id,status,completed_at) select '${id}',id,'completed',now() from lessons limit 1;
insert into module_progress(user_id,module_id) select '${id}',id from learning_modules limit 1;
insert into learning_path_progress(user_id,learning_path_id) select '${id}',id from learning_paths limit 1;
insert into assessment_versions(assessment_id,version,context,sheet,coverage)
select id,1,'{}','{"tasks":[]}','qa' from module_assessments where module_id=md5('module1-1')::uuid on conflict do nothing;
insert into assessment_attempts(assessment_id,version,user_id,request_id,total,earned,pending)
select id,1,'${id}',gen_random_uuid(),20,15,0 from module_assessments where module_id=md5('module1-1')::uuid;
insert into assessment_outcomes(attempt_id,task_id,max_points,manual,state,points)
select id,gen_random_uuid(),20,true,'graded',15 from assessment_attempts where user_id='${id}';
insert into assessment_review_events(attempt_id,task_id,revision,feedback,points)
select o.attempt_id,o.task_id,1,'QA feedback',15 from assessment_outcomes o join assessment_attempts a on a.id=o.attempt_id where a.user_id='${id}';
commit;`)
async function run() {
  const o = await owner()
  const email = 'qa-' + randomUUID() + '@example.test'
  const learner = await register(email),
    id = learner.id
  assert.match(id, /^[a-f0-9-]{36}$/)
  const rpc = async (
    action,
    operation = 'reset',
    ticket = null,
    actor = o.id,
    target = id,
    confirmation = operation.toUpperCase(),
  ) => {
    const { data, error } = await admin.rpc('qa_accounts', {
      p_actor: actor,
      p_action: action,
      p_target: target,
      p_operation: operation,
      p_ticket: ticket,
      p_confirmation: confirmation,
    })
    if (error) throw Error(error.message)
    if (data?.reserved) {
      await admin.auth.admin.deleteUser(target)
      return rpc('verify', 'delete', ticket, actor, target)
    }
    return data
  }
  const protectedTables = [
    'learning_paths',
    'learning_modules',
    'lessons',
    'lesson_activities',
    'module_assessments',
    'assessment_versions',
    'badges',
    'assessment_withdrawals',
  ]
  const digest = () =>
    sql(
      'select ' +
        protectedTables
          .map(
            (name) =>
              "(select md5(string_agg(row_to_json(x)::text,'' order by row_to_json(x)::text)) from " +
              name +
              ' x)',
          )
          .join(',') +
        ",(select count(*) from lesson_progress where user_id<>'" +
        id +
        "'),(select count(*) from user_badges where user_id<>'" +
        id +
        "')",
    )
  const profile = () => sql("select row_to_json(p) from profiles p where id='" + id + "'")
  assert.equal((await rpc('preview')).error, 'protected')
  assert.equal((await rpc('preview', 'delete', null, o.id, o.id)).error, 'forbidden')
  assert.equal((await rpc('list', 'reset', null, id)).error, 'forbidden')
  assert((await learner.db.rpc('qa_accounts', { p_actor: o.id, p_action: 'list' })).error)
  sql("select tc_admin.designate_synthetic('" + id + "','SYNTHETIC ONLY " + id + "')")
  seed(id)
  const history = digest(),
    identity = profile()
  const generation = async () => (await learner.db.rpc('qa_draft_generation')).data
  const initial = await generation()
  assert(initial)
  const first = await rpc('preview')
  assert(first.ticket, JSON.stringify(first))
  for (const key of [
    'activity_attempts',
    'challenge_attempts',
    'challenge_progress',
    'bug_reports',
    'ai_evaluations',
    'lesson_progress',
    'module_progress',
    'learning_path_progress',
    'assessment_attempts',
    'assessment_outcomes',
    'assessment_review_events',
    'user_badges',
  ])
    assert(first.counts[key] > 0, key)
  assert.equal((await rpc('execute', 'reset', first.ticket, o.id, id, 'wrong')).error, 'stale')
  const expired = await rpc('preview')
  sql(
    "update tc_admin.qa_previews set expires_at=now()-interval '1 second' where ticket='" +
      expired.ticket +
      "'",
  )
  assert.equal((await rpc('execute', 'reset', expired.ticket)).error, 'stale')
  const stale = await rpc('preview')
  sql(
    "update assessment_review_events set feedback='changed' where attempt_id in (select id from assessment_attempts where user_id='" +
      id +
      "')",
  )
  assert.equal((await rpc('execute', 'reset', stale.ticket)).error, 'stale')
  const preview = await rpc('preview')
  assert.equal((await rpc('execute', 'reset', preview.ticket)).ok, true)
  assert.equal((await rpc('execute', 'reset', preview.ticket)).error, 'stale')
  assert.notEqual(await generation(), initial)
  assert.equal(identity, profile())
  assert.equal(history, digest())
  assert.equal(
    Object.values((await rpc('preview')).counts).reduce((a, b) => a + b),
    0,
  )
  assert((await learner.db.auth.getUser()).data.user)
  console.log(
    'PASS reset, ownership, role, session, previews, stale feedback, replay, other users and curriculum',
  )
  seed(id)
  const bucket = 'qa-' + randomUUID()
  const { error } = await admin.storage.createBucket(bucket)
  if (error) throw Error(error.message)
  const object = id + '/avatar.txt'
  const upload = await admin.storage.from(bucket).upload(object, 'owned file')
  if (upload.error) throw Error(upload.error.message)
  // Use the actual Storage API to create a user-owned file under a one-bucket policy.
  sql(
    "create policy qa_upload on storage.objects for insert to authenticated with check(bucket_id='" +
      bucket +
      "' and (storage.foldername(name))[1]=auth.uid()::text)",
  )
  try {
    const owned = await learner.db.storage.from(bucket).upload(id + '/owned.txt', 'owned test')
    if (owned.error) throw Error(owned.error.message)
    assert.equal((await rpc('preview', 'delete')).error, 'storage')
    assert.equal(identity, profile())
  } finally {
    sql('drop policy qa_upload on storage.objects')
    await admin.storage.from(bucket).remove([object, id + '/owned.txt'])
    await admin.storage.deleteBucket(bucket)
  }
  const interrupted = await rpc('preview', 'delete')
  assert(
    (
      await admin.rpc('qa_accounts', {
        p_actor: o.id,
        p_target: id,
        p_action: 'execute',
        p_operation: 'delete',
        p_ticket: interrupted.ticket,
        p_confirmation: 'DELETE',
      })
    ).data.reserved,
  )
  assert.equal((await rpc('preview')).error, 'busy')
  assert.equal(profile(), identity)
  sql("update tc_admin.qa_deletions set expires_at=now()-interval '1 second' where target='" + id + "'")
  const candidate = await rpc('preview', 'delete')
  assert.equal(
    sql("select count(*) from tc_admin.events where target='" + id + "' and outcome='expired'"),
    '1',
  )
  assert(candidate.ticket, JSON.stringify(candidate))
  assert(candidate.counts.sessions && candidate.counts.identities)
  sql(
    "create table tc_admin.qa_dependency(id uuid references auth.users(id));insert into tc_admin.qa_dependency values('" +
      id +
      "')",
  )
  try {
    assert.equal((await rpc('execute', 'delete', candidate.ticket)).error, 'rollback')
    assert.equal(profile(), identity)
    assert.equal((await rpc('preview', 'delete')).counts.assessment_review_events, 1)
    assert((await learner.db.auth.getUser()).data.user)
  } finally {
    sql('drop table tc_admin.qa_dependency')
  }
  const ready = await rpc('preview', 'delete')
  const results = await Promise.all([
    rpc('execute', 'delete', ready.ticket),
    rpc('execute', 'delete', ready.ticket),
  ])
  assert.equal(results.filter((r) => r.ok).length, 1, JSON.stringify(results))
  assert.equal(profile(), '')
  assert.equal(history, digest())
  assert.equal(sql("select count(*) from auth.users where id='" + id + "'"), '0')
  assert.equal(sql("select count(*) from auth.sessions where user_id='" + id + "'"), '0')
  assert.equal(sql("select count(*) from auth.identities where user_id='" + id + "'"), '0')
  assert((await learner.db.rpc('curriculum_learner_snapshot')).error)
  assert((await learner.db.auth.getUser()).error)
  assert((await learner.db.auth.refreshSession({ refresh_token: learner.session.refresh_token })).error)
  assert.equal(
    sql(
      "select count(*) from tc_admin.events where target='" +
        id +
        "' and action='qa-execute-delete' and outcome='ok'",
    ),
    '1',
  )
  const event = (await rpc('list')).history.find(
    (e) => e.target === id && e.action === 'qa-execute-delete' && e.outcome === 'ok',
  )
  assert.equal(event.actor, o.id)
  assert.equal(event.record_counts.assessment_review_events, 1)
  assert.equal(event.record_counts.auth_users, 1)
  assert.equal(event.record_counts.completed_lessons, 1)
  const replacement = await register(email)
  assert.notEqual(replacement.id, id)
  assert.equal((await rpc('preview', 'delete', null, o.id, replacement.id)).error, 'protected')
  const uid = replacement.id
  sql("select tc_admin.designate_synthetic('" + uid + "','SYNTHETIC ONLY " + uid + "')")
  const beforeRoleChange = await rpc('preview', 'delete', null, o.id, uid)
  assert(beforeRoleChange.ticket)
  for (const action of ['promote', 'revoke']) {
    const change = await admin.rpc('admin_access', { p_actor: o.id, p_action: action, p_body: { id: uid } })
    assert(change.data?.ok, JSON.stringify(change))
    assert.equal((await rpc('list', 'reset', null, uid)).error, 'forbidden')
    assert.equal((await rpc('preview', 'delete', null, o.id, uid)).error, 'protected')
    assert.equal((await rpc('execute', 'delete', beforeRoleChange.ticket, o.id, uid)).error, 'protected')
  }
  assert.throws(() => sql("select tc_admin.designate_synthetic('" + uid + "','SYNTHETIC ONLY " + uid + "')"))
  console.log('PASS expired preview, protected admin, retirement on promotion and demotion')
  console.log(
    'PASS Storage guard, rollback, concurrent delete, session rejection, audit and same-email registration',
  )
}
run().catch((e) => {
  console.error(
    e.stderr?.slice(-500) || e.message,
    e.stack?.split('\n').find((l) => l.includes('verify.cjs')),
  )
  process.exitCode = 1
})
