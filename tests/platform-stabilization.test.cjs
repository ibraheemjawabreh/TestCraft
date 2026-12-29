require('../scripts/register-ts.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { createHash, randomUUID } = require('node:crypto')
const { PGlite } = require('@electric-sql/pglite')
const { gradeTask } = require('../src/lib/assessments/grade.ts')
const migration = '20261212203825_platform_stabilization.sql'
const actor = n => '00000000-0000-4000-8000-00000000000' + n
const id = key => createHash('md5').update(key).digest('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/,'$1-$2-$3-$4-$5')
const pair = value => ({en:value,ar:'عربي '+value})
const task = (extra = {}) => ({
 id:randomUUID(),kind:'boolean',prompt:pair('Validate the current response'),objective:pair('Check the requirement'),
 explanation:pair('Use the documented expectation'),rubric:pair('Private reference for grading'),
 points:99,skill:'status-validation',scenario:'phase51',difficulty:'beginner',tags:[],options:[],targets:[],
 correct:['true'],partial:false,manual:false,check:null,...extra,
})

test('Phase 5.1 eligibility, educational progress, achievements and preservation', async t => {
 const db = new PGlite()
 const as = (person, sql, args=[]) => db.transaction(async tx => {
   await tx.exec("set local role authenticated;set local request.jwt.claim.sub='"+actor(person)+"'")
   return (await tx.query(sql,args)).rows
 })
 const rpc = async (person,name,args=[],types=[]) => (await as(person,
   'select public.'+name+'('+args.map((_,i)=>'$'+(i+1)+(types[i]?'::'+types[i]:'')).join(',')+') result',args))[0].result
 const studio = async(person,action,module=null,body={}) => (await db.query(
  'select public.assessment_studio($1,$2,$3,$4) result',[actor(person),action,module,JSON.stringify(body)] )).rows[0].result
 const snapshot = person => rpc(person,'curriculum_learner_snapshot')
 const hashes = async tables => Object.fromEntries(await Promise.all(tables.map(async name => [name,
   (await db.query('select md5(coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text)::text,\'[]\')) h from public.'+name+' t')).rows[0].h])))
 const auto=task(),manual=task({kind:'short',prompt:pair('Explain the observation'),points:1,manual:true,correct:[]})
 const sheet={title:pair('Module assessment'),tasks:[auto,manual]}
 const module=id('module1-1'),next=id('module1-2'),lesson=id('lesson1-1-12')
 async function publish(target,draft=sheet,fields={}) {
   const state=await studio(1,'manage',target)
   return studio(1,'save',target,{draft,revision:state.revision,coverage:state.coverage,publish:true,token:'',approval:'',...fields})
 }
 let initialLegacy,attempt
 try {
  for(const file of ['tests/fixtures/database.sql','tests/fixtures/curriculum-deletion-progress.sql',
   ...fs.readdirSync('supabase/migrations').filter(n=>Number(n.slice(0,3))>=20&&n<migration).sort().map(n=>'supabase/migrations/'+n),
   'tests/fixtures/student-perf.sql','tests/fixtures/student-account.sql','tests/fixtures/student-challenge-hub.sql']) {
   await db.exec(fs.readFileSync(file,'utf8').replace(/^\uFEFF/u,''))
  }
  if(process.env.TESTCRAFT_DEBUG)console.error('Phase51: base fixtures loaded')
  // Normalize only this isolated benchmark learner: eleven completed lessons in Module 01.
  await db.query('delete from lesson_progress where user_id=$1',[actor(2)])
  await db.query('delete from module_progress where user_id=$1',[actor(2)])
  await db.query('delete from learning_path_progress where user_id=$1',[actor(2)])
  await db.query("insert into lesson_progress(user_id,lesson_id,status,completed_at) select $1,id,'completed',now() from lessons where module_id=$2 and is_published and sort_order<=11",[actor(2),module])
  const nullableLegacy=randomUUID()
  await db.query("insert into badges(id,badge_key,name,name_ar,description,description_ar) values($1,null,'Legacy retained achievement','إنجاز سابق محفوظ','Historical award without a recorded date.','إنجاز سابق دون تاريخ مسجل.')",[nullableLegacy])
  await db.query('insert into user_badges(user_id,badge_id,earned_at) values($1,$2,null)',[actor(2),nullableLegacy])
  const historical=['xp_transactions','user_badges','assessment_versions','assessment_attempts','assessment_outcomes','assessment_review_events','lesson_progress','bug_reports','challenge_attempts']
  const before=await hashes(historical)
  await db.exec('set statement_timeout=15000')
  await db.exec(fs.readFileSync('supabase/migrations/'+migration,'utf8'))
  {
    const previous = await Promise.all([snapshot(2), snapshot(3), rpc(2,'curriculum_path_study',['bench-1'])])
    await db.exec(fs.readFileSync('supabase/migrations/20261223115917_learning_latency.sql','utf8'))
    assert.deepEqual(await Promise.all([snapshot(2), snapshot(3), rpc(2,'curriculum_path_study',['bench-1'])]), previous)
  }
  if(process.env.TESTCRAFT_DEBUG)console.error('Phase51: migration loaded')
  assert.deepEqual(await hashes(historical),before,'Migration preserves all historical records; no automatic backfill')
  initialLegacy=await hashes(['xp_transactions','bug_reports','challenge_attempts','profiles'])
  await t.test('published assessment metadata is visible while incomplete; direct opening and submission denied',async()=>{
    if(process.env.TESTCRAFT_DEBUG)console.error('Phase51: publish fixture assessment')
    assert.equal((await publish(module)).version,1)
    if(process.env.TESTCRAFT_DEBUG)console.error('Phase51: read path metadata')
    const status=(await rpc(2,'curriculum_path_status',[id('path1')])).find(m=>m.id===module)
    if(process.env.TESTCRAFT_DEBUG)console.error('Phase51: metadata read')
    assert.equal(status.allowed,true)
    assert.equal(status.assessment,true)
    assert.equal(status.assessment_info.tasks,2)
    assert.equal(status.assessment_info.max_points,100)
    assert.equal(status.assessment_info.completed_lessons,11)
    assert.equal(status.assessment_info.remaining_lessons,1)
    assert.equal(status.assessment_info.available,false)
    assert(!JSON.stringify(status).includes('Private reference'))
    assert.equal((await studio(2,'load',module)).error,'not-found')
    assert.equal((await studio(2,'grading',module)).error,'not-found')
    assert.equal((await studio(2,'submit',module,{version:1,request:randomUUID(),outcomes:[]})).error,'not-found')
    assert.equal(await rpc(2,'curriculum_can_read_module',[next]),false)
  })
  if(process.env.TESTCRAFT_DEBUG)console.error('Phase51: initial access assertions finished')
  await t.test('atomic final-lesson completion opens next-module lessons without any assessment submission or XP',async()=>{
    await db.query("insert into lessons(id,module_id,learning_path_id,slug,title,title_en,title_ar,is_published) values($1,$2,$3,'draft-only','Draft','Draft','مسودة',false)",[randomUUID(),module,id('path1')])
    if(process.env.TESTCRAFT_DEBUG)console.error('Phase51: complete lesson')
    const result=await rpc(2,'curriculum_complete_lesson',[lesson])
    if(process.env.TESTCRAFT_DEBUG)console.error('Phase51: lesson completed')
    assert.equal(result.moduleCompleted,true)
    assert.equal(result.nextLessonId,id('lesson1-2-1'))
    {
      const fresh = await rpc(2,'curriculum_lesson_navigation',[lesson])
      assert.deepEqual(result.navigation, {completed:fresh.completed,total:fresh.total,
        next:{id:fresh.next.id,available:fresh.next.available}})
      assert.equal((await rpc(2,'curriculum_path_study',[null])).lesson_id,result.nextLessonId)
    }
    assert.equal(await rpc(2,'curriculum_can_read_lesson',[id('lesson1-2-1')]),true)
    assert.equal((await studio(2,'load',module)).version,1)
    const study=await rpc(2,'curriculum_path_study',['bench-1'])
    assert(study.available.includes(id('lesson1-2-1')))
    assert(study.available.includes(id('lesson1-1-1')),'Completed lessons remain accessible')
    assert.equal((await snapshot(2)).completed,12)
    assert.equal((await snapshot(2)).paths.find(p=>p.id===id('path1')).completed,12)
    assert.deepEqual(await hashes(['xp_transactions','bug_reports','challenge_attempts','profiles']),initialLegacy)
    const oldDate=(await db.query('select completed_at from lesson_progress where user_id=$1 and lesson_id=$2',[actor(2),lesson])).rows[0].completed_at
    await rpc(2,'curriculum_complete_lesson',[lesson])
    assert.deepEqual((await db.query('select completed_at from lesson_progress where user_id=$1 and lesson_id=$2',[actor(2),lesson])).rows[0].completed_at,oldDate)
    assert.equal((await rpc(2,'curriculum_award_lesson',[lesson])).totalXpAwarded,0)
  })
  await t.test('pending, failed, skipped and graded assessments do not control module progression',async()=>{
    const outcomes=sheet.tasks.map(q=>gradeTask(q,q.manual?'Describe the observed evidence and expected result.':'true'))
    const submission=await studio(2,'submit',module,{version:1,request:randomUUID(),outcomes})
    assert(submission.id)
    attempt=submission.id
    const pending=await studio(2,'result',attempt)
    assert.equal(pending.attempt.pending,1)
    assert.equal(pending.attempt.earned,99)
    assert.equal(await rpc(2,'curriculum_can_read_lesson',[id('lesson1-2-1')]),true)
    const badges=(await snapshot(2)).achievements
    assert(badges.find(b=>b.key==='assessment_ready').earned_at)
    assert.equal(badges.find(b=>b.key==='high_achiever').earned_at,null)
    assert.equal(badges.find(b=>b.key==='perfect_score').earned_at,null)
    assert.equal((await studio(1,'review',attempt,{task:manual.id,revision:0,points:1,feedback:'Verified.'})).ok,true)
    const final=(await snapshot(2)).achievements
    assert(final.find(b=>b.key==='high_achiever').earned_at)
    assert(final.find(b=>b.key==='perfect_score').earned_at)
    const failed=await studio(2,'submit',module,{version:1,request:randomUUID(),outcomes:sheet.tasks.map(q=>gradeTask(q,undefined))})
    assert(failed.id)
    assert.equal((await studio(2,'result',failed.id)).attempt.earned,0)
    assert.equal(await rpc(2,'curriculum_can_read_module',[next]),true)
    const count=(await db.query('select count(*)::int n from user_badges where user_id=$1',[actor(2)])).rows[0].n
    await rpc(2,'curriculum_reconcile_achievements');await rpc(2,'curriculum_reconcile_achievements')
    assert.equal((await db.query('select count(*)::int n from user_badges where user_id=$1',[actor(2)])).rows[0].n,count)
  })
  await t.test('milestones use distinct lessons, exact module counts and immutable version totals',async()=>{
    const data=await snapshot(2)
    assert.equal(data.completed_modules,1)
    assert.equal(data.submitted_assessments,1)
    assert.equal(data.submissions,2)
    assert.equal(data.completed_paths,0)
    for(const key of ['first_lesson_completed','ten_lessons','module_master'])assert(data.achievements.find(b=>b.key===key).earned_at,key)
    assert.equal((await publish(module,{title:pair('Version two'),tasks:[task({points:10})]})).version,2)
    const history=await studio(2,'result',attempt)
    assert.equal(history.attempt.total,100)
    assert.equal(history.attempt.version,1)
    assert.equal((await snapshot(2)).best_score,100)
  })
  await t.test('empty modules do not accidentally unlock assessments or divide by zero',async()=>{
    const empty=randomUUID()
    await db.query("insert into learning_modules(id,learning_path_id,slug,title_en,title_ar,sort_order,is_published) values($1,$2,'empty-module','Empty','فارغ',0,true)",[empty,id('path3')])
    assert.equal((await publish(empty,{title:pair('Empty module assessment'),tasks:[task({prompt:pair('Empty module task'),scenario:'empty',skill:'empty'})]})).version,1)
    const row=(await rpc(2,'curriculum_path_status',[id('path3')])).find(m=>m.id===empty)
    assert.equal(row.ready,false);assert.equal(row.assessment_info.total_lessons,0);assert.equal(row.assessment_info.available,false)
    assert.equal((await studio(2,'load',empty)).error,'not-found')
    assert.equal((await rpc(2,'curriculum_module_completion',[empty])).ready,false)
  })
  await t.test('self-only reconciliation and snapshot ownership cannot be manipulated by student clients',async()=>{
    assert.equal((await snapshot(3)).completed,0)
    await assert.rejects(()=>as(3,'select testcraft_learning_private.reconcile($1)',[actor(2)]),/permission denied/u)
    await assert.rejects(()=>as(3,"insert into user_badges(user_id,badge_id,earned_at) select $1,id,now() from badges limit 1",[actor(3)]),/permission denied/u)
    await assert.rejects(()=>as(3,'select public.curriculum_badges($1)',[actor(2)]),/Forbidden/u)
    assert.equal((await studio(3,'result',attempt)).error,'not-found')
    await db.exec('set role anon')
    await assert.rejects(()=>db.query('select public.curriculum_learner_snapshot()'),/permission denied/u)
    const summary=(await db.query('select public.curriculum_public_summary() value')).rows[0].value
    await db.exec('reset role')
    assert.equal(summary.paths,4);assert.equal(summary.lessons,192)
    assert.equal(summary.modules,17)
    assert.equal(summary.assessments,2)
    assert.equal(summary.tasks,2)
    assert(!JSON.stringify(summary).includes('Private reference'))
    assert(!JSON.stringify(summary).includes('correct'))
  })
  await t.test('score milestones use exact finalized percentages rather than rounded display scores',async()=>{
    const target=id('module2-1')
    const tasks=[
      task({points:100,prompt:pair('Threshold status A'),skill:'threshold-a',scenario:'boundary'}),
      task({points:100,prompt:pair('Threshold status B'),skill:'threshold-b',scenario:'boundary'}),
      task({kind:'short',points:50,prompt:pair('Threshold evidence'),skill:'threshold-c',scenario:'boundary',manual:true,correct:[]}),
    ]
    await db.query("insert into lesson_progress(user_id,lesson_id,status,completed_at) select $1,id,'completed',now() from lessons where module_id=$2 and is_published on conflict(user_id,lesson_id) do update set completed_at=excluded.completed_at",[actor(3),target])
    assert.equal((await publish(target,{title:pair('Boundary assessment'),tasks})).version,1)
    const saved=await studio(3,'submit',target,{version:1,request:randomUUID(),outcomes:tasks.map(q=>gradeTask(q,q.manual?'Evidence for the boundary review.':'true'))})
    assert(saved.id)
    await studio(1,'review',saved.id,{task:tasks[2].id,revision:0,points:24,feedback:'Boundary below ninety percent.'})
    const below=await snapshot(3)
    assert.equal(below.best_score,89.6)
    assert.equal(below.achievements.find(b=>b.key==='high_achiever').earned_at,null)
    assert.equal((await studio(3,'overview')).find(a=>a.module_id===target).best,89.6)
    await studio(1,'review',saved.id,{task:tasks[2].id,revision:1,points:25,feedback:'Verified ninety percent boundary.'})
    const exact=await snapshot(3)
    assert(exact.achievements.find(b=>b.key==='high_achiever').earned_at)
    assert.equal(exact.achievements.find(b=>b.key==='perfect_score').earned_at,null)
  })
  await t.test('legacy awards stay archived, new path and explorer achievements use actual published lessons',async()=>{
    await db.query("update learning_paths set slug=case sort_order when 1 then 'qa-foundations' when 2 then 'web-application-testing' when 3 then 'api-testing' else slug end")
    await db.query("insert into lesson_progress(user_id,lesson_id,status,completed_at) select $1,l.id,'completed',now() from lessons l join learning_modules m on m.id=l.module_id join learning_paths p on p.id=m.learning_path_id where l.is_published and l.archived_at is null and m.is_published and m.archived_at is null and p.slug in ('qa-foundations','web-application-testing','api-testing') on conflict(user_id,lesson_id) do update set completed_at=excluded.completed_at,status='completed'",[actor(2)])
    const data=await snapshot(2)
    assert.equal(data.completed,144)
    for(const key of ['qa_foundations_graduate','web_testing_graduate','api_testing_graduate','testcraft_explorer'])assert(data.achievements.find(b=>b.key===key).earned_at,key)
    assert.equal((await db.query("select count(*)::int n from badges where archived")).rows[0].n,6)
    assert.equal((await db.query("select count(*)::int n from badges where not archived")).rows[0].n,10)
    const retained=data.achievements.find(b=>b.id===nullableLegacy)
    assert.equal(retained.legacy,true);assert.equal(retained.earned,true);assert.equal(retained.earned_at,null)
    assert.deepEqual(await hashes(['xp_transactions','bug_reports','challenge_attempts','profiles']),initialLegacy)
  })
 } finally { await db.close() }
})
