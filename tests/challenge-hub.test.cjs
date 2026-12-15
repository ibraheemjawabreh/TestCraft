require('../scripts/register-ts.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const Module = require('node:module')
const { PGlite } = require('@electric-sql/pglite')
const { reportSubmissionSchema } = require('../src/lib/validations/bug-report.ts')
const { reportReviewSchema } = require('../src/lib/validations/report-review.ts')

const challenge = 'f7a5d7b2-5f52-1884-a902-a2c5a147b331'
const actor = n => '00000000-0000-4000-8000-00000000000'+n
const request = n => '70000000-0000-4000-8000-00000000000'+n
const report = {
  title:'The form accepts malformed email', environment:'Chrome test environment',
  evidence_url:'https://example.test/report-evidence', reported_severity:'High',
  steps_to_reproduce:'Open the form, enter malformed email, and submit.',
  expected_result:'The email validation message should be shown.',
  actual_result:'The form accepts malformed email and submits.',
}

test('report and review schemas validate content, ownership fields, duplicates and URLs', () => {
  const input={...report,challengeId:challenge,request_id:request(1)}
  assert(reportSubmissionSchema.safeParse(input).success)
  for (const change of [
    {title:'      '},{environment:''},{evidence_url:'javascript:alert(1)'},
    {evidence_url:'https://user:secret@example.test'},{user_id:actor(3)},
    {status:'Reviewed'},{reported_severity:'made-up'},
  ]) assert(!reportSubmissionSchema.safeParse({...input,...change}).success)
  const review={attemptId:request(1),challengeId:challenge,status:'rejected',isPassed:false,adminFeedback:'Reproduction did not match.',
    reportUpdates:[{id:request(2),status:'Rejected'}]}
  assert(reportReviewSchema.safeParse(review).success)
  assert(!reportReviewSchema.safeParse({...review,adminFeedback:''}).success)
  assert(!reportReviewSchema.safeParse({...review,reportUpdates:[...review.reportUpdates,...review.reportUpdates]}).success)
})

test('report HTTP handler accepts Arabic content up to the form limits', async () => {
  const auth = require('../src/lib/auth/api-auth.ts')
  const load = Module._load
  const calls = []
  Module._load = function(name, parent, ...rest) {
    if (name === '@/lib/auth/api-auth') return {
      ...auth,
      apiUser: async () => ({ db: { rpc: async (name, args) => {
        calls.push({name,args})
        return { data: { id:request(1), attemptId:request(2) } }
      } } }),
    }
    return load.call(this, name, parent, ...rest)
  }
  let POST
  try { ({ POST } = require('../src/app/api/academy/reports/route.ts')) } finally { Module._load = load }
  const arabic = {
    title:'أ'.repeat(140), environment:'أ'.repeat(500), steps_to_reproduce:'أ'.repeat(3000),
    expected_result:'أ'.repeat(1500), actual_result:'أ'.repeat(1500),
    evidence_url:'https://example.test/'+'أ'.repeat(1950),
  }
  const body = JSON.stringify({...report,...arabic,challengeId:challenge,request_id:request(1)})
  assert(Buffer.byteLength(body) > 16000)
  const response = await POST(new Request('http://127.0.0.1/api/academy/reports',{method:'POST',body}))
  assert.equal(response.status,201,await response.text())
  assert.equal(calls[0].name,'curriculum_submit_challenge_report')
  assert.deepEqual(calls[0].args.p_report,{...report,...arabic})
})

test('database contracts enforce attempt, ownership, locked review and exactly-once XP', async () => {
  const db=new PGlite()
  const run=(n,sql,args=[])=>db.transaction(async tx=>{
    await tx.exec('set local role '+(n?'authenticated':'anon'))
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[n?actor(n):''])
    return (await tx.query(sql,args)).rows
  })
  const start=n=>run(n,'select public.curriculum_start_challenge_attempt($1) data',[challenge]).then(rows=>rows[0].data)
  const submit=(n,attempt,req,values=report)=>run(n,'select public.curriculum_submit_challenge_report($1,$2,$3,$4) data',
    [challenge,attempt,req,JSON.stringify(values)]).then(rows=>rows[0].data)
  const review=(n,attempt,status,updates)=>run(n,'select public.curriculum_finalize_challenge_review($1,$2,$3,$4,$5,$6,$7) data',
    [attempt,challenge,status,'Saved reviewer reason',status==='approved',JSON.stringify(updates),[]])
  try {
    // This suite verifies the legacy challenge workflow before Assessment Studio retirement.
    const migrations=fs.readdirSync('supabase/migrations').filter(n=>Number(n.slice(0,3))>=20&&n<'20261110183924_assessment_studio.sql').sort()
    for (const file of ['tests/fixtures/database.sql','tests/fixtures/curriculum-deletion-progress.sql',
      ...migrations.map(n=>'supabase/migrations/'+n),'tests/fixtures/student-perf.sql','tests/fixtures/student-account.sql',
      'tests/fixtures/student-challenge-hub.sql']) await db.exec(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''))
    await assert.rejects(()=>start(0),/permission denied/)
    await assert.rejects(()=>start(3),/Challenge unavailable/)
    await assert.rejects(()=>run(2,'select practical_app_config from challenges where id=$1',[challenge]),/permission denied/)
    await assert.rejects(()=>run(2,'select matched_hidden_bug_id from bug_reports'),/permission denied/)
    assert.equal((await run(2,'select id from hidden_bugs where challenge_id=$1',[challenge])).length,0)
    await assert.rejects(()=>run(2,'select public.curriculum_admin_challenges($1)',[challenge]),/Administrator required/)

    const a=await start(2)
    assert.equal((await start(2)).id,a.id)
    assert.deepEqual(a.config,{validEmail:'demo@fixture.test',validPassword:'Test@12345'})
    await assert.rejects(()=>submit(2,a.id,request(1),{...report,environment:''}),/Invalid report data/)
    await assert.rejects(()=>run(2,"insert into bug_reports(user_id,challenge_id,attempt_id,status) values($1,$2,$3,'Reviewed')",
      [actor(2),challenge,a.id]),/Report review fields are admin-only/)
    const r=await submit(2,a.id,request(1))
    assert.equal(r.attemptId,a.id)
    assert.deepEqual(await submit(2,a.id,request(1)),r)
    assert.equal((await run(3,'select id from bug_reports where id=$1',[r.id])).length,0)
    assert.equal((await run(2,'select status from bug_reports where id=$1',[r.id]))[0].status,'Pending')
    await assert.rejects(()=>review(2,a.id,'approved',[]),/Administrator required/)
    await assert.rejects(()=>review(1,a.id,'approved',[]),/Report list changed/)
    assert.equal((await run(1,'select status from challenge_attempts where id=$1',[a.id]))[0].status,'submitted')
    await run(1,"update challenge_attempts set status='reviewing' where id=$1",[a.id])
    await assert.rejects(()=>submit(2,a.id,request(2)),/Attempt is unavailable/)
    const reviews=[{id:r.id,status:'Reviewed',adminClassification:'valid_bug',feedback:'Reproduced with the supplied steps.'}]
    await Promise.all([review(1,a.id,'approved',reviews),review(1,a.id,'approved',reviews)])
    await assert.rejects(()=>review(1,a.id,'rejected',[{id:r.id,status:'Rejected'}]),/already reviewed/)
    assert.equal((await run(2,'select admin_feedback from bug_reports where id=$1',[r.id]))[0].admin_feedback,reviews[0].feedback)
    assert.equal((await db.query("select count(*)::int as count from xp_transactions where source_id=$1 and reason='challenge_approved'",[a.id])).rows[0].count,1)
    assert.deepEqual((await db.query(`select b.badge_key from user_badges ub join badges b on b.id=ub.badge_id
      where ub.user_id=$1 and b.badge_key in ('first_approved_challenge','first_bug_report') order by b.badge_key`,[actor(2)])).rows,
      [{badge_key:'first_approved_challenge'},{badge_key:'first_bug_report'}])
    const retry=await start(2)
    assert.notEqual(retry.id,a.id)
    const rejected=await submit(2,retry.id,request(3))
    await review(1,retry.id,'rejected',[{id:rejected.id,status:'Rejected',adminClassification:'needs_improvement'}])
    assert.deepEqual(await run(2,'select status from bug_reports where id=$1',[rejected.id]),[{status:'Rejected'}])
    assert.deepEqual(await run(2,'select status from challenge_attempts where id=$1',[a.id]),[{status:'approved'}])
    await db.query('update challenges set module_id=null,lesson_id=null where id=$1',[challenge])
    assert.equal((await start(3)).status,'started')
  } finally { await db.close() }
})
