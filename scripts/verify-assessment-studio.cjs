// Isolated Chrome run. Start student-perf-fixture.cjs and the production build on loopback.
const { chromium, expect } = require('@playwright/test')
const assert = require('node:assert/strict')
const { createHash, randomUUID } = require('node:crypto')
const fs = require('node:fs')
const app = 'http://localhost:3210'
const backend = 'http://127.0.0.1:3211'
const screenshots = 'docs/phase-4-assessment-screenshots'
const output = '.test-output/assessment-browser.json'
const timings = []
const md5uuid = value => createHash('md5').update(value).digest('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')
const id = md5uuid('module1-1')
const studio = '/en/admin/curriculum/assessments/' + id
const work = '/en/academy/assessments/' + id
const answerSecret = 'Review the specification for the expected behavior.'
const rubricSecret = 'Give credit for title, reproducibility and evidence.'
const feedback = 'Clear evidence. Add the exact browser version.'
const response = async path => {
  const r = await fetch(backend + path)
  assert.equal(r.status, 200)
  return r.json()
}
async function context(browser, user, width = 1280) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' })
  ctx.setDefaultTimeout(15000)
  if (user) {
    const session = await response('/__session?user=' + user)
    assert(session, 'Fixture account ' + user)
    await ctx.addCookies([{ name: 'sb-127-auth-token', value: 'base64-' + Buffer.from(JSON.stringify(session)).toString('base64url'),
      url: app, sameSite: 'Lax', httpOnly: true }])
  }
  return ctx
}
const heading = (page, name) => page.getByRole('heading', { name, exact: true, level: 1 })
async function sample(name, run, page, hard = false) {
  await response('/__events')
  const begin = performance.now()
  await run()
  const readyMs = performance.now() - begin
  const events = await response('/__events')
  const navigation = hard ? await page.evaluate(() => {
    const entry = performance.getEntriesByType('navigation')[0]
    const scripts = performance.getEntriesByType('resource').filter(item => item.name.endsWith('.js'))
    return { ttfbMs: entry?.responseStart, documentBytes: entry?.encodedBodySize,
      jsBytes: scripts.reduce((total, item) => total + item.encodedBodySize, 0) }
  }) : {}
  timings.push({ name, readyMs: Math.round(readyMs * 10) / 10, ...navigation,
    auth: events.filter(e => e.path.startsWith('/auth/')).length,
    data: events.filter(e => e.path.startsWith('/rest/')).length,
    sqlMs: Math.round(events.reduce((sum, e) => sum + e.sqlMs, 0) * 10) / 10 })
}
async function shot(page, name) {
  await page.screenshot({ path: screenshots + '/' + name + '.jpg', quality: 84, animations: 'disabled' })
}
const pair = (en, ar) => ({ en, ar })
async function fillPair(panel, name, en, ar) {
  await panel.getByLabel(name + ' (EN)', { exact: true }).fill(en)
  await panel.getByLabel(name + ' (AR)', { exact: true }).fill(ar)
}
const template = (kind, fields) => ({
  id: randomUUID(), kind, prompt: pair('A practice task', 'مهمة تدريبية'), objective: pair('Verify behavior', 'تحقّق من السلوك'),
  explanation: pair('Use a deterministic comparison.', 'استخدم مقارنة حتمية.'), rubric: pair('', ''),
  points: 10, skill: 'HTTP', scenario: 'product lookup', difficulty: 'beginner', tags: ['testing'],
  options: [], targets: [], correct: [], partial: false, manual: false, check: null, ...fields,
})
async function importTasks(page, tasks) {
  await page.getByLabel('Import assessment JSON', { exact: true }).setInputFiles({
    name: 'assessment.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'testcraft-assessment-v1', tasks })),
  })
  await expect(page.getByRole('heading', { name: /Student preview/ })).toBeVisible()
}
async function go(page, route) {
  const r = await page.goto(app + route)
  assert(r?.ok(), route + ': ' + r?.status())
}

;(async () => {
  fs.mkdirSync(screenshots, { recursive: true })
  fs.mkdirSync('.test-output', { recursive: true })
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const admin = await context(browser, 1)
    const student = await context(browser, 2)
    const other = await context(browser, 3, 390)
    const guest = await context(browser)
    const a = await admin.newPage()
    const s = await student.newPage()
    const m = await other.newPage()

    await go(a, '/en/admin/curriculum')
    const moduleLink = a.locator('a[href="' + studio + '"]')
    await a.locator('details').filter({ has: moduleLink }).locator('summary').click()
    await moduleLink.click()
    await expect(heading(a, 'Assessment Studio')).toBeVisible()
    await expect(a.getByText('The draft question bank is empty.')).toBeVisible()
    await fillPair(a, 'Assessment title', 'Verification practice', 'تدريب التحقّق')
    await a.getByRole('button', { name: 'Add task', exact: true }).click()
    await a.getByRole('button', { name: 'Save draft', exact: true }).click()
    await expect(a.getByRole('status').filter({ hasText: 'Draft saved' })).toBeVisible()
    await a.getByText('1. Single choice · 10 points', { exact: true }).click()
    const card = a.locator('details').filter({ hasText: '1. Single choice · 10 points' })
    await fillPair(card, 'Task prompt', 'What should QA check first?', 'ما أول شيء يفحصه المختبر؟')
    await fillPair(card, 'Learning objective', 'Identify a reliable expectation.', 'حدّد التوقّع الموثوق.')
    await card.getByLabel('Skill', { exact: true }).fill('requirements')
    await card.getByLabel('Scenario identifier', { exact: true }).fill('scope verification')
    await fillPair(card, 'Items 1', 'Read the specification', 'اقرأ المواصفات')
    await fillPair(card, 'Items 2', 'Guess from the last release', 'خمّن من الإصدار السابق')
    await card.getByRole('radio', { name: /Read the specification/ }).check()
    await fillPair(card, 'Explanation after submission', answerSecret, 'راجع المواصفات لمعرفة السلوك المتوقّع.')

    const manual = template('bug_report', {
      prompt: pair('Rewrite this report: The checkout is broken.', 'أعد صياغة التقرير: الدفع معطّل.'),
      manual: true, skill: 'reporting', scenario: 'checkout', rubric: pair(rubricSecret, 'امنح نقاطًا للعنوان والخطوات والأدلة.'),
    })
    const api = template('api', {
      prompt: pair('Run a request for a product that does not exist.', 'اطلب منتجًا غير موجود.'),
      check: 'product-missing',
    })
    await importTasks(a, [manual, api])
    await expect(a.getByText('No potential duplicates found.')).toBeVisible()
    await shot(a, 'studio-en')
    await a.getByRole('button', { name: 'Publish version' }).click()
    await expect(a.getByText('Published version 1', { exact: true })).toBeVisible()
    await expect(a.getByRole('status').filter({ hasText: 'Version 1 published.' })).toBeVisible()
    await expect(a.getByRole('button', { name: 'Publish version' })).toBeDisabled()
    await a.getByRole('button', { name: 'Copy student link' }).click()
    await expect(a.getByRole('textbox', { name: 'Link for student accounts' })).toHaveValue(app + work)

    const gate = await guest.request.get(app + work, { maxRedirects: 0 })
    assert.equal(gate.status(), 307)
    assert.match(gate.headers().location, /\/en\/login\?redirectTo=/)
    await go(s, '/en/academy/home')
    await expect(s.locator('main').getByRole('link', { name: 'My Assessments', exact: true }))
      .toHaveAttribute('href', '/en/academy/assessments')
    await sample('My Assessments', async () => {
      await go(s, '/en/academy/assessments')
      await expect(heading(s, 'My Assessments')).toBeVisible()
      await expect(s.getByText('Published version 1 · 3 tasks', { exact: true })).toBeVisible()
    }, s, true)
    assert.equal(await s.locator('header a[href="/en/academy/challenges"]').count(), 0)
    await go(s, '/en/academy/challenges')
    await expect(s).toHaveURL(app + '/en/academy/assessments')
    await go(s, '/en/academy')
    await expect(s.locator('a[href="' + work + '"]').first()).toBeVisible()

    await go(s, '/en/learning-paths')
    await s.getByRole('link', { name: 'View Path: Benchmark path 1', exact: true }).click()
    await expect(s).toHaveURL(app + '/en/learning-paths/bench-1')
    const completedLesson = s.getByRole('link', { name: 'Benchmark lesson 1.1', exact: true })
    await completedLesson.click()
    await expect(heading(s, 'Benchmark lesson 1.1')).toBeVisible()

    await go(s, '/ar/learning-paths/bench-1')
    await expect(s.getByRole('link', { name: 'الدرس 1.1', exact: true }))
      .toHaveAttribute('href', '/ar/academy/lessons/' + md5uuid('lesson1-1-1'))
    await s.getByRole('link', { name: 'تقييم الوحدة', exact: true }).click()
    await expect(s).toHaveURL(app + work.replace(/^\/en\//, '/ar/'))

    await go(s, '/en/learning-paths/bench-1')
    const lockedModule = s.locator('details').filter({ hasText: 'Benchmark module 2' })
    await lockedModule.locator('summary').click()
    await expect(lockedModule.getByText('Benchmark lesson 2.1', { exact: true })).toBeVisible()
    await expect(lockedModule.getByRole('link', { name: 'Benchmark lesson 2.1', exact: true })).toHaveCount(0)
    await expect(lockedModule.getByRole('link', { name: 'Practice Module', exact: true })).toHaveCount(0)
    await s.getByRole('link', { name: 'Practice Module', exact: true }).click()
    await expect(s).toHaveURL(app + work)

    await go(s, '/en/academy/lessons/' + md5uuid('lesson1-1-12'))
    await expect(heading(s, 'Benchmark lesson 1.12')).toBeVisible()
    await expect(s.getByRole('button', { name: 'Mark as Complete', exact: true })).toBeVisible()
    await s.getByRole('link', { name: 'Practice Module', exact: true }).click()
    await expect(s).toHaveURL(app + work)
    console.log('PASS: completed lesson titles, locked lesson labels, and assessment links in the outline and final lesson')

    await sample('Open assessment', async () => {
      await go(s, work)
      await expect(heading(s, 'Verification practice')).toBeVisible()
      await expect(s.getByText('Published version 1', { exact: true })).toBeVisible()
    }, s, true)
    const html = await (await student.request.get(app + work)).text()
    assert(!html.includes(answerSecret))
    assert(!html.includes(rubricSecret))
    await s.getByRole('radio', { name: 'Read the specification' }).check()
    await s.getByRole('button', { name: 'Next', exact: true }).click()
    await s.getByLabel('Your answer').fill('Checkout: submit a populated cart. Expected confirmation. Observed a blank page.')
    await s.getByRole('button', { name: 'Next', exact: true }).click()
    await s.getByLabel('Product ID').fill('100')
    await sample('Run synthetic API request', async () => {
      const [http] = await Promise.all([
        s.waitForResponse(r => r.url().includes('/api/assessments?product=100')),
        s.getByRole('button', { name: 'Run request' }).click(),
      ])
      assert.equal(http.status(), 404)
      await expect(s.locator('output')).toHaveText(/HTTP 404.*product_not_found/)
    }, s)
    await sample('Submit and display provisional result', async () => {
      await s.getByRole('button', { name: 'Submit assessment' }).click()
      await expect(s).toHaveURL(/\/academy\/assessments\/results\//)
      await expect(s.getByText(/20\/30 · Provisional/)).toBeVisible()
    }, s)
    const first = new URL(s.url()).pathname
    await expect(s.getByText(answerSecret, { exact: false })).toBeVisible()
    assert.equal(await s.getByText(rubricSecret, { exact: true }).count(), 0)
    await expect(s.getByText(/Pending review/, { exact: false }).first()).toBeVisible()
    const denied = await other.request.get(app + first, { maxRedirects: 0 })
    assert.equal(denied.status(), 404)
    const attempt = first.split('/').at(-1)
    const gradeDenied = await other.request.post(app + '/api/assessments', { data: {
      action: 'review', attempt, task: manual.id, revision: 0, points: 10, feedback: 'Untrusted',
    } })
    assert.equal(gradeDenied.status(), 403)

    await sample('Open assessment reviews', async () => {
      await go(a, '/en/admin/assessment-reviews')
      await expect(a.getByText(rubricSecret, { exact: true })).toBeVisible()
    }, a, true)
    await shot(a, 'review-en')
    await a.getByLabel(/Points \/ 10/).fill('8')
    await a.getByLabel('Feedback or reopening reason').fill(feedback)
    await a.getByRole('button', { name: 'Complete review' }).click()
    await expect(a.getByText('No manual submissions on this page.')).toBeVisible()
    await sample('Open graded result', async () => {
      await go(s, first)
      await expect(s.getByText(feedback, { exact: true })).toBeVisible()
      await expect(s.getByText(/28\/30 · Final/)).toBeVisible()
    }, s, true)
    await s.getByRole('link', { name: 'Retry assessment' }).click()
    await expect(s).toHaveURL(app + work)
    await expect(s.getByRole('heading', { name: 'Attempt history' })).toBeVisible()
    await s.getByRole('button', { name: 'Submit assessment' }).click()
    await expect(s.getByText(/0\/30 · Final/)).toBeVisible()
    assert.notEqual(new URL(s.url()).pathname, first)
    await go(s, first)
    await expect(s.getByText(/28\/30 · Final/)).toBeVisible()

    await go(m, '/ar/academy/assessments/' + id)
    await expect(m.locator('html')).toHaveAttribute('dir', 'rtl')
    await expect(heading(m, 'تدريب التحقّق')).toBeVisible()
    await m.getByRole('combobox', { name: 'تبديل المظهر' }).selectOption('light')
    await expect(m.locator('html')).toHaveClass(/\blight\b/)
    assert(await m.evaluate(() => document.documentElement.scrollWidth <= 391))
    await m.getByRole('radio', { name: 'اقرأ المواصفات' }).check()
    await shot(m, 'student-ar-light')
    await m.getByRole('button', { name: 'إرسال التقييم' }).click()
    await expect(m).toHaveURL(/\/ar\/academy\/assessments\/results\//)
    const own = new URL(m.url()).pathname.replace(/^\/ar/u, '/en')
    assert.equal((await student.request.get(app + own)).status(), 404)
    await go(s, '/en/academy/reports')
    await expect(s.getByText('Benchmark report', { exact: true }).first()).toBeVisible()

    await go(a, '/en/admin/curriculum/assessments/' + md5uuid('module2-1'))
    await importTasks(a, [template('boolean', {
      prompt: pair('What should QA check first!', 'ما أول شيء يفحصه المختبر؟'),
      correct: ['true'], skill: 'planning', scenario: 'advanced review',
    })])
    await expect(a.getByText(/Benchmark module 1 · What should QA check first/)).toBeVisible()
    await a.getByRole('button', { name: 'Publish version' }).click()
    await expect(a.locator('main').getByRole('alert')).toHaveText(/Review the matches/)
    await a.getByLabel('Reason to approve legitimate progression').fill('This is a later knowledge check.')
    await a.getByRole('button', { name: 'Publish version' }).click()
    await expect(a.getByText('Published version 1', { exact: true })).toBeVisible()

    // Reproduce an accidental publication followed by removing every task from its saved draft.
    const wrongModule = '/en/admin/curriculum/assessments/' + md5uuid('module3-1')
    const correctModule = '/en/admin/curriculum/assessments/' + md5uuid('module3-2')
    const misplaced = Array.from({ length: 5 }, (_, i) => template('boolean', {
      prompt: pair('Registry lifecycle case ' + i, 'حالة دورة السجل ' + i),
      correct: ['true'], skill: 'registry-' + i, scenario: 'lifecycle-' + i,
    }))
    await go(a, wrongModule)
    await importTasks(a, misplaced)
    await a.getByRole('button', { name: 'Publish version', exact: true }).click()
    await expect(a.getByText('Published version 1', { exact: true })).toBeVisible()
    for (let i = 0; i < misplaced.length; i++) {
      const task = a.locator('details').filter({ hasText: 'Remove from draft' }).first()
      await task.locator('summary').click()
      await task.getByRole('button', { name: 'Remove from draft', exact: true }).click()
    }
    await expect(a.getByText('Unsaved draft changes. Save the draft to update its questions.')).toBeVisible()
    await a.getByRole('button', { name: 'Save draft', exact: true }).click()
    await expect(a.getByRole('status').filter({ hasText: 'Draft saved' })).toBeVisible()
    await a.reload()
    await expect(a.getByText('The draft question bank is empty.')).toBeVisible()
    await expect(a.getByText('Published version 1', { exact: true })).toBeVisible()
    await go(a, correctModule)
    await importTasks(a, misplaced)
    const matches = a.locator('li').filter({ has: a.getByRole('link', { name: 'Open assessment', exact: true }) })
    await expect(matches).toHaveCount(5)
    for (const match of await matches.all()) await expect(match).toContainText('Exact · Published version 1')
    await a.getByRole('button', { name: 'Publish version', exact: true }).click()
    await expect(a.locator('main').getByRole('alert')).toHaveText(/Review the matches/)
    await a.getByRole('button', { name: 'Save draft', exact: true }).click()
    await expect(a.getByRole('status').filter({ hasText: 'Draft saved' })).toBeVisible()
    await go(a, wrongModule)
    await a.getByRole('button', { name: 'Withdraw published assessment', exact: true }).click()
    const withdrawal = a.getByRole('alertdialog')
    await expect(withdrawal.getByRole('button', { name: 'Confirm withdrawal', exact: true })).toBeDisabled()
    await withdrawal.getByRole('button', { name: 'Cancel', exact: true }).click()
    await expect(a.getByText('Published version 1', { exact: true })).toBeVisible()
    await a.getByRole('button', { name: 'Withdraw published assessment', exact: true }).click()
    await withdrawal.getByLabel('Withdrawal reason', { exact: true }).fill('Questions were published in the wrong module.')
    await withdrawal.getByRole('button', { name: 'Confirm withdrawal', exact: true }).click()
    await expect(a.getByRole('status').filter({ hasText: 'Published assessment withdrawn.' })).toBeVisible()
    await expect(a.getByRole('button', { name: 'Copy student link', exact: true })).toHaveCount(0)
    await a.reload()
    await expect(a.getByText(/Published version 1 withdrawn/)).toBeVisible()
    await go(a, correctModule)
    await a.getByRole('button', { name: 'Preview and check duplicates', exact: true }).click()
    await expect(a.getByText('No potential duplicates found.')).toBeVisible()
    await a.getByRole('button', { name: 'Publish version', exact: true }).click()
    await expect(a.getByText('Published version 1', { exact: true })).toBeVisible()
    await go(s, first)
    await expect(s.getByText(/28\/30 · Final/)).toBeVisible()
    console.log('PASS: five active exact duplicates, saved deletion, withdrawal confirmation and audit, correct-module publication, historical result')

    fs.writeFileSync(output, JSON.stringify({ browser: browser.version(), fixtureLatencyMs: 60, timings }, null, 2))
    console.table(timings)
    console.log('PASS: Chrome Studio authoring, incomplete draft, import, publish, practical response, retry, review, isolation, legacy archive, bilingual mobile and duplicate approval')
    await Promise.all([admin.close(), student.close(), other.close(), guest.close()])
  } finally {
    await browser.close()
  }
})().catch(error => { console.error(error); process.exitCode = 1 })

