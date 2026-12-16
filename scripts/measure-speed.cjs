// Only use with the isolated student-perf-fixture and its production Next build.
const { chromium } = require('@playwright/test')
const assert = require('node:assert/strict'),
  fs = require('node:fs')
const origin = 'http://127.0.0.1:3210',
  fixture = 'http://127.0.0.1:3211'
const read = async (path) => (await fetch(fixture + path)).json()
const median = (xs) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)]
async function main() {
  const meta = await read('/__meta'),
    samples = []
  const b = await chromium.launch({ channel: 'chrome' })
  const errors = []
  try {
    const session = await read('/__session?user=2')
    const cookie = 'base64-' + Buffer.from(JSON.stringify(session)).toString('base64url')
    for (let i = -1; i < 5; i++) {
      const p = await b.newPage()
      p.setDefaultTimeout(10000)
      p.on('pageerror', (e) => errors.push(e.message))
      await p.context().addCookies([{ url: origin, name: 'sb-127-auth-token', value: cookie }])
      async function time(name, action, ready) {
        await read('/__events')
        const start = performance.now()
        await action()
        if (name === 'open') await ready.waitFor()
        else
          await p.waitForFunction((n) => {
            const main = document.querySelector('main')
            if (!main) return false
            if (n === 'save')
              return [...main.querySelectorAll('a')].some((a) => a.textContent.trim() === 'Next Lesson')
            if (n === 'lesson') return main.querySelector('h1')?.textContent.includes('Benchmark lesson 1.2')
            if (n === 'paths')
              return main.querySelector('article h3')?.textContent.includes('Benchmark path 1')
            return main.textContent.includes(
              { home: 'Student Home', academy: 'Benchmark module 1', progress: 'My Progress' }[n],
            )
          }, name)
        const ms = Math.round(performance.now() - start)
        await p.waitForTimeout(550)
        const requests = await read('/__events')
        assert(
          !requests.some((r) => r.status >= 400 && r.status !== 406),
          JSON.stringify(requests.map((x) => [x.path, x.status])),
        )
        const row = {
          name,
          ms,
          requests: requests.length,
          bytes: requests.reduce((s, x) => s + x.bytes, 0),
          paths: requests.map((x) => x.path),
        }
        if (i >= 0) samples.push(row)
        console.log(name, ms, row.requests)
      }
      const go = (path) => () => p.goto(origin + '/en/' + path, { waitUntil: 'domcontentloaded' })
      await time('home', go('academy/home'), p.getByText('Student Home', { exact: true }).first())
      await time(
        'paths',
        () => p.locator('header a[href="/en/learning-paths"]').first().click(),
        p.locator('main article h3').filter({ hasText: 'Benchmark path 1' }).first(),
      )
      await time('academy', go('academy'), p.getByText('Benchmark module 1', { exact: true }).first())
      await time(
        'lesson',
        () =>
          p
            .locator('main a[href$="' + meta.lesson + '"]')
            .last()
            .click(),
        p.getByRole('heading', { name: 'Benchmark lesson 1.2' }).first(),
      )
      await time(
        'progress',
        () => p.locator('header a[href="/en/academy/progress"]').first().click(),
        p.getByText('My Progress', { exact: true }).first(),
      )
      const id = require('crypto')
        .createHash('md5')
        .update('lesson1-1-' + (i + 5))
        .digest('hex')
        .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')
      const button = p.getByRole('button', { name: 'Mark as Complete' })
      await time('open', go('academy/lessons/' + id), button)
      const progress = p.locator('main progress').first()
      const count = await progress.evaluate((node) => node.value)
      await time('save', () => button.click(), p.getByRole('link', { name: 'Next Lesson', exact: true }))
      assert((await read('/__progress?id=' + id)).completed_at)
      await p.waitForFunction((previous) => document.querySelector('main progress')?.value === previous + 1, count)
      await p.close()
    }
    assert.deepEqual(errors, [])
    const summary = [...new Set(samples.map((x) => x.name))].map((name) => {
      const rows = samples.filter((x) => x.name === name)
      return {
        name,
        ...Object.fromEntries(['ms', 'requests', 'bytes'].map((k) => [k, median(rows.map((r) => r[k]))])),
      }
    })
    console.table(summary)
    fs.writeFileSync(process.argv[2], JSON.stringify({ summary, samples }, null, 2))
  } finally {
    await b.close()
  }
}
main().catch((e) => {
  console.error(e.message.slice(0, 800))
  process.exitCode = 1
})
