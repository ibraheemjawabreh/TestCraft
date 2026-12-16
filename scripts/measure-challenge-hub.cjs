// Production Next.js against the loopback PostgREST/PGlite fixture only.
const { chromium, expect } = require('@playwright/test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const app = 'http://127.0.0.1:3210'
const backend = 'http://127.0.0.1:3211'
const json = async path => {
  const response = await fetch(backend + path)
  assert.equal(response.status,200,path)
  return response.json()
}
async function context(browser, actor, options = {}) {
  const ctx = await browser.newContext({ viewport:{width:1280,height:900}, reducedMotion:'reduce', ...options })
  if (actor) {
    const session = await json('/__session?user='+actor)
    await ctx.addCookies([{name:'sb-127-auth-token',value:'base64-'+Buffer.from(JSON.stringify(session)).toString('base64url'),url:app}])
  }
  return ctx
}
const heading = (p,name) => p.getByRole('heading',{name,exact:true})
const screenshots = '.test-output/phase4-screenshots'

async function verify(browser, meta) {
  fs.mkdirSync(screenshots,{recursive:true})
  const path = '/en/academy/challenges/'+meta.challenge
  const archive = '/en/academy/reports/'
  const title = 'Sign-in accepts malformed email'
  const feedback = 'Reproduced the issue. Your test clearly isolates email validation.'
  const [student, other, reviewer, guest] = await Promise.all([
    context(browser,2),context(browser,3,{viewport:{width:390,height:844},isMobile:true,hasTouch:true}),context(browser,1),context(browser,0),
  ])
  try {
    const blockedGuest = await guest.request.get(app+path,{maxRedirects:0})
    assert.equal(blockedGuest.status(),307)
    assert.equal((await guest.request.post(app+'/api/academy/challenges/start',{data:{challengeId:meta.challenge}})).status(),401)
    await json('/__events')
    const prefetched = await student.request.get(app+path,{headers:{RSC:'1','Next-Router-Prefetch':'1'}})
    assert.equal(prefetched.status(),200)
    const prefetchBody = await prefetched.text()
    assert(!/never-return-this|invalid_email_validation_missing|Other learner private report/.test(prefetchBody))
    assert.deepEqual((await json('/__challenge')).attempts,[])
    assert((await json('/__events')).every(e=>!['POST','PATCH'].includes(e.method) || e.path.endsWith('/curriculum_can_enter_lab')))

    const p = await student.newPage()
    await p.goto(app+path)
    await heading(p,'Report hub challenge').waitFor()
    await p.getByText('Test validation with valid and invalid email addresses.',{exact:true}).waitFor()
    await p.getByText('Historical sign-in report',{exact:true}).waitFor()
    assert.equal(await p.getByText('Other learner private report',{exact:true}).count(),0)
    assert.deepEqual((await json('/__challenge')).attempts,[])
    const firstAttempt = p.waitForResponse(r=>new URL(r.url()).pathname==='/api/academy/challenges/start')
    await p.getByRole('button',{name:'Start attempt',exact:true}).click()
    const start = await firstAttempt
    assert.equal(start.status(),200,await start.text())
    const started = (await start.json()).data
    assert.equal(started.config.validEmail,'demo@fixture.test')
    assert(!Object.hasOwn(started.config,'privateMarker'))
    const duplicateStart = await student.request.post(app+'/api/academy/challenges/start',{data:{challengeId:meta.challenge}})
    assert.equal((await duplicateStart.json()).data.id,started.id)
    await p.getByText('demo@fixture.test',{exact:true}).waitFor()
    const simulator = p.locator('section').filter({has:p.getByText('demo@fixture.test',{exact:true})}).filter({has:p.getByLabel('Email',{exact:true})}).last()
    await simulator.getByLabel('Email',{exact:true}).fill('bad-email')
    await simulator.getByLabel('Password',{exact:true}).fill('Test@12345')
    const simulation = p.waitForResponse(r=>r.url().endsWith('/api/academy/lab') && r.request().postDataJSON().action.type==='login')
    await simulator.locator('button[type="submit"]').click()
    const interaction = await simulation
    assert.equal(interaction.status(),200,await interaction.text())
    const simulated = await interaction.json()
    assert.equal(simulated.data.view.submitted,1)
    assert.equal(simulated.data.errors?.email,undefined)
    assert.doesNotMatch(JSON.stringify(simulated),/privateMarker|invalid_email_validation_missing/)
    const form = p.locator('form').filter({has:p.locator('#report-title')})
    await p.getByText('Submit Bug Report',{exact:true}).first().click()
    await form.locator('button[type="submit"]').click()
    await form.getByText('Describe the testing environment in at least 3 characters.',{exact:true}).waitFor()
    assert.equal((await json('/__challenge')).reports.length,1)

    await form.locator('[name="environment"]').fill('Chrome, English, local TestCraft login lab')
    await form.locator('[name="evidence_url"]').fill('https://example.test/qa-evidence')
    await form.locator('#report-title').fill(title)
    await form.locator('#report-steps').fill('1. Open sign-in. 2. Enter a malformed email and a valid password. 3. Submit.')
    await form.locator('#report-expected').fill('The form should reject a malformed email.')
    await form.locator('#report-actual').fill('The malformed email passed the validation step.')
    await form.getByText('High',{exact:true}).click()
    await p.route('**/api/academy/reports', route => route.abort(), {times:1})
    const submit = form.locator('button[type="submit"]')
    await submit.click()
    await form.getByRole('alert').waitFor()
    assert.equal(await form.locator('#report-title').inputValue(),title)
    const submitted = p.waitForResponse(r=>new URL(r.url()).pathname==='/api/academy/reports')
    await submit.click()
    const submission = await submitted
    assert.equal(submission.status(),201,await submission.text())
    const report = await submission.json()
    const body = submission.request().postDataJSON()
    assert.equal(report.attemptId,started.id)
    const duplicates = await Promise.all([1,2].map(()=>student.request.post(app+'/api/academy/reports',{data:body})))
    for (const response of duplicates) assert.equal((await response.json()).id,report.id)
    const posted = await json('/__challenge')
    assert.equal(posted.reports.filter(r=>r.title===title).length,1)
    assert.equal(posted.attempts.length,1)
    assert.equal(posted.attempts[0].status,'submitted')
    assert.equal(posted.attempts[0].awarded_xp,0)
    await expect(p.locator('#my-reports')).toContainText(title)
    const card = p.locator('#my-reports li').filter({hasText:title})
    await card.getByRole('link',{name:'View report'}).click()
    await heading(p,title).last().waitFor()
    const detail = p.locator('#report-detail')
    await expect(detail).toContainText('Pending review')
    await expect(detail).toContainText('The form should reject a malformed email.')
    await expect(detail).toContainText('Chrome, English, local TestCraft login lab')
    assert.equal(await detail.getByRole('link',{name:/evidence/i}).getAttribute('href'),'https://example.test/qa-evidence')
    await p.evaluate(()=>window.scrollTo(0,0))
    await p.screenshot({path:screenshots+'/pending-en.png',fullPage:true})
    console.log('PASS: read-only challenge open and RSC prefetch, explicit reusable attempt, validation, failure recovery and idempotent submission')

    const denied = await other.request.get(app+archive+report.id,{maxRedirects:0})
    assert.equal(denied.status(),404)
    const owned = await student.request.get(app+archive+report.id,{maxRedirects:0})
    assert.equal(owned.status(),307)
    assert.equal(new URL(owned.headers().location,app).searchParams.get('report'),report.id)
    const fallback = await p.goto(app+archive+meta.orphan)
    assert.equal(fallback.status(),200)
    await heading(p,'Historical standalone report').waitFor()
    await p.getByText('Historical review reason',{exact:true}).waitFor()

    const adminPage = await reviewer.newPage()
    const reviewPath = '/en/admin/challenges/'+meta.challenge+'/submissions/'+started.id
    await adminPage.goto(app+reviewPath)
    await adminPage.getByText(title).waitFor()
    await expect(adminPage.getByRole('link',{name:/evidence/i})).toHaveAttribute('href','https://example.test/qa-evidence')
    const reviewEndpoint = '/en/admin/challenges/api/review-attempt'
    const review = {attemptId:started.id,challengeId:meta.challenge,status:'approved',isPassed:true,adminFeedback:'Attempt meets the reporting requirements.',
      reportUpdates:[{id:report.id,status:'Reviewed',adminClassification:'valid_bug',feedback}]}
    assert.equal((await student.request.post(app+reviewEndpoint,{data:review})).status(),403)
    await adminPage.getByLabel('Report classification',{exact:true}).selectOption('valid_bug')
    await adminPage.getByLabel('Reviewer feedback',{exact:true}).fill(feedback)
    await adminPage.getByLabel('Admin Feedback',{exact:true}).fill(review.adminFeedback)
    await adminPage.getByRole('button',{name:'Approve',exact:true}).click()
    const [saveRequest] = await Promise.all([
      adminPage.waitForRequest(r=>r.url().endsWith(reviewEndpoint) && r.method()==='POST'),
      adminPage.getByRole('button',{name:'Save Review',exact:true}).click(),
    ])
    const [first, retry] = await Promise.all([
      saveRequest.response(),reviewer.request.post(app+reviewEndpoint,{data:saveRequest.postDataJSON()}),
    ])
    assert.equal(first.status(),200,await first.text())
    assert.equal(retry.status(),200,await retry.text())
    await expect(adminPage.getByText('Review saved successfully.',{exact:true})).toBeVisible()
    await adminPage.reload()
    await expect(adminPage.getByRole('button',{name:'Save Review',exact:true})).toBeDisabled()
    assert.equal((await reviewer.request.post(app+reviewEndpoint,{data:{...review,status:'rejected',isPassed:false}})).status(),409)
    assert.equal((await student.request.post(app+'/api/academy/reports',{data:{...body,request_id:crypto.randomUUID()}})).status(),409)
    const reviewed = await json('/__challenge')
    assert.equal(reviewed.attempts[0].status,'approved')
    assert.equal(reviewed.attempts[0].awarded_xp,150)
    assert.equal(reviewed.reports.find(r=>r.id===report.id).admin_feedback,feedback)
    await p.goto(app+path+'?report='+report.id+'#report-detail')
    await expect(detail).toContainText('Confirmed bug')
    await expect(detail).toContainText(feedback)
    await expect(p.locator('main header').first()).toContainText('Challenge completed')
    await p.evaluate(()=>window.scrollTo(0,0))
    await p.screenshot({path:screenshots+'/reviewed-en.png',fullPage:true})
    console.log('PASS: owner-only historical links, admin evidence, persistent review and one reward across concurrent retries')

    const secondAttempt = await student.request.post(app+'/api/academy/challenges/start',{data:{challengeId:meta.challenge}})
    assert.equal(secondAttempt.status(),200,await secondAttempt.text())
    const nextId = (await secondAttempt.json()).data.id
    assert.notEqual(nextId,started.id)
    const secondReport = await student.request.post(app+'/api/academy/reports',{data:{...body,attemptId:nextId,request_id:crypto.randomUUID()}})
    assert.equal(secondReport.status(),201,await secondReport.text())
    const secondReportId = (await secondReport.json()).id
    const notPassed = await reviewer.request.post(app+reviewEndpoint,{data:{...review,attemptId:nextId,isPassed:false,
      reportUpdates:[{id:secondReportId,status:'Reviewed',adminClassification:'needs_improvement'}]}})
    assert.equal(notPassed.status(),200,await notPassed.text())
    assert.deepEqual((await json('/__challenge')).attempts.map(a=>a.awarded_xp),[150,0])
    await p.reload()
    await expect(p.locator('main header').first()).toContainText('Challenge completed')
    await expect(p.locator('main header').first()).toContainText('XP earned 150')
    console.log('PASS: a later attempt approved without a pass preserves prior completion and XP')

    const m = await other.newPage()
    const arPath = path.replace('/en/','/ar/')
    await m.goto(app+arPath+'?report='+meta.otherReport)
    await heading(m,'تحدّي التقارير').waitFor()
    assert.equal(await m.locator('html').getAttribute('dir'),'rtl')
    await expect(m.locator('#report-detail')).toContainText('Other learner private feedback')
    assert.equal(await m.getByText(feedback,{exact:true}).count(),0)
    assert.equal(await m.getByRole('button',{name:'ابدأ المحاولة',exact:true}).count(),0)
    await expect(m.locator('main header').first()).toContainText('متطلبات غير مكتملة')
    await m.evaluate(()=>window.scrollTo(0,0))
    assert(await m.evaluate(()=>document.documentElement.scrollWidth<=391))
    await m.screenshot({path:screenshots+'/history-ar-mobile.png',fullPage:true})
    console.log('PASS: Arabic RTL mobile, private report isolation and prerequisite lock')
  } finally {
    await Promise.all([student.close(),other.close(),reviewer.close(),guest.close()])
  }
}

async function measure(browser, meta, mode) {
  const base = '/en/academy/challenges/'+meta.challenge
  const samples = []
  for (let i=0;i<7;i++) {
    const ctx = await context(browser,2)
    try {
      const page = await ctx.newPage()
      await page.addInitScript(()=>{
        window.hubLcp=0
        new PerformanceObserver(list=>{for(const entry of list.getEntries()) window.hubLcp=entry.startTime})
          .observe({type:'largest-contentful-paint',buffered:true})
      })
      await json('/__events')
      const start = performance.now()
      assert.equal((await page.goto(app+base,{waitUntil:'domcontentloaded'})).status(),200)
      await heading(page,'Report hub challenge').waitFor()
      await page.getByText('Historical sign-in report',{exact:true}).waitFor()
      const ready = performance.now()-start
      await page.waitForTimeout(450)
      const vitals = await page.evaluate(()=>{
        const doc=performance.getEntriesByType('navigation')[0]
        const js=performance.getEntriesByType('resource').filter(r=>new URL(r.name).origin===location.origin&&new URL(r.name).pathname.endsWith('.js'))
        return {ttfb:doc.responseStart,lcp:window.hubLcp,js:js.reduce((total,r)=>total+r.encodedBodySize,0)}
      })
      const calls = await json('/__events')
      const nav = performance.now()
      if (mode==='before') {
        await page.locator('footer a[href="/en/academy/reports"]').click()
        await heading(page,'Your Reports').waitFor()
      } else {
        await page.locator('#my-reports').getByRole('link',{name:'View report'}).first().click()
        await page.locator('#report-detail').getByRole('heading',{name:'Historical sign-in report',exact:true}).waitFor()
      }
      samples.push({ready,...vitals, db:calls.filter(e=>e.path.startsWith('/rest/')).length,
        auth:calls.filter(e=>e.path.startsWith('/auth/')).length,
        writes:calls.filter(e=>e.path.endsWith('/challenge_attempts')||e.path.endsWith('/challenge_progress')).filter(e=>e.method!=='GET').length,
        reportNavigation:performance.now()-nav})
    } finally { await ctx.close() }
  }
  const summary = Object.fromEntries(Object.keys(samples[0]).map(k=>[k,Math.round(samples.map(s=>s[k]).sort((a,b)=>a-b)[3]*10)/10]))
  fs.mkdirSync('.test-output',{recursive:true})
  fs.writeFileSync('.test-output/phase4-hub-'+mode+'.json',JSON.stringify({browser:browser.version(),summary,samples},null,2))
  console.table(summary)
}

;(async()=>{
  const mode=process.argv[2]||'after'
  const meta=await json('/__challenge')
  const browser=await chromium.launch({channel:'chrome'})
  try { await (mode==='verify' ? verify(browser,meta) : measure(browser,meta,mode)) }
  finally { await browser.close() }
})().catch(error=>{console.error(error);process.exitCode=1})
