// Only run on the isolated Phase 5.1 fixture with tests/fixtures/admin-access.sql.
const { chromium, expect } = require('@playwright/test')
const assert = require('node:assert/strict')
const app = 'http://localhost:3210',
  backend = 'http://127.0.0.1:3211'
const base = app + '/en/admin'
const uid = (n) => '00000000-0000-4000-8000-00000000000' + n
const errors = []
async function session(browser, n) {
  const c = await browser.newContext({ viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce' })
  const value = await (await fetch(backend + '/__session?user=' + n)).json()
  assert.equal(value.user.id, uid(n))
  await c.addCookies([
    {
      name: 'sb-127-auth-token',
      value: 'base64-' + Buffer.from(JSON.stringify(value)).toString('base64url'),
      url: app,
    },
  ])
  const p = await c.newPage()
  p.setDefaultTimeout(18000)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error' && /hydrat|React|uncaught/i.test(m.text())) errors.push(m.text())
  })
  return p
}
async function capture(p, name) {
  await p.evaluate(() => document.fonts.ready)
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + ' overflow')
  await p.screenshot({ path: '.test-output/phase52/' + name + '.png', animations: 'disabled', fullPage: true })
}
async function go(p, suffix) {
  const r = await p.goto(base + suffix)
  assert(r.ok(), suffix + ' ' + r.status())
  await expect(p.locator('main')).not.toContainText(/unavailable|could not load/i)
}
async function post(p, action, n, origin = app) {
  return (
    await p.request.post(app + '/api/admin/access', { headers: { Origin: origin }, data: { action, id: uid(n) } })
  ).status()
}
async function choose(p, label, value) {
  await p.getByRole('button', { name: label, exact: true }).click()
  await p.getByRole('menuitemradio', { name: value, exact: true }).click()
  await expect(p.getByRole('menu')).toHaveCount(0)
}
;(async () => {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const p = await session(browser, 1),
      s = await session(browser, 3)
    await go(p, '')
    await expect(p.locator('main')).toContainText('Registered learners')
    await expect(p.locator('main')).not.toContainText(/XP|challenges/i)
    await choose(p, 'Toggle theme', 'Light')
    await capture(p, 'dashboard')
    const menu = p.getByRole('button', { name: 'Account menu' })
    await menu.focus()
    await p.keyboard.press('Enter')
    await expect(p.getByRole('menu')).toContainText('Owner')
    await capture(p, 'account')
    await p.keyboard.press('Escape')
    await expect(menu).toBeFocused()
    for (const [path, heading] of [
      ['/curriculum', 'Learning Management'],
      ['/assessments', 'Assessments'],
      ['/assessment-reviews', 'Assessment Reviews'],
      ['/achievements', 'Achievements'],
      ['/archive', 'Archive'],
      ['/users', 'Users & Access'],
    ]) {
      await p.locator('aside a[href="/en/admin' + path + '"]').click()
      await expect(p.locator('aside [aria-current="page"]')).toHaveAttribute('href', '/en/admin' + path)
      await expect(p.locator('main h1').first()).toBeVisible()
      await expect(p.locator('main')).not.toContainText(/unavailable|could not load/i)
      console.log('opened', heading)
    }
    await capture(p, 'users')
    await p.getByLabel('Search', { exact: true }).fill('fixture3@')
    await p.getByRole('button', { name: 'Apply' }).click()
    await expect(p.locator('tbody tr')).toHaveCount(1)
    await p.locator('tbody a').first().click()
    await expect(p.getByRole('button', { name: 'Make admin' })).toBeVisible()
    assert.equal(await post(s, 'promote', 3), 403)
    assert.equal(await post(p, 'promote', 3, 'https://untrusted.example'), 403)
    assert.equal(await post(p, 'revoke', 1), 409)
    await s.goto(base + '/users')
    assert(!s.url().startsWith(base))
    async function change(title) {
      await p.getByRole('button', { name: title }).click()
      await p.getByRole('button', { name: 'Confirm', exact: true }).click()
      await expect(p.getByRole('dialog')).toHaveCount(0)
    }
    await change('Make admin')
    await expect(p.getByRole('button', { name: 'Remove admin access' })).toBeVisible()
    await go(s, '/users')
    await expect(s.locator('main')).not.toContainText('Invitations')
    assert.equal(await post(s, 'promote', 2), 403)
    await change('Remove admin access')
    await expect(p.getByRole('button', { name: 'Make admin' })).toBeVisible()
    assert.equal(await post(s, 'promote', 2), 403)
    await s.reload()
    assert(!s.url().startsWith(base))
    await go(p, '/users?tab=invitations')
    await expect(p.getByRole('button', { name: 'Invite administrator' })).toBeVisible()
    const api=app+'/api/admin/access'
    const invite=email=>p.request.post(api,{headers:{Origin:app},data:{action:'invite',email}})
    assert.equal((await invite('fixture2@example.test')).status(),409)
    assert.equal((await invite('fail@example.test')).status(),502)
    await p.getByRole('button',{name:'Invite administrator'}).click()
    await p.getByLabel('Recipient email').fill('invite@example.test')
    await p.getByRole('button',{name:'Confirm',exact:true}).click()
    await expect(p.getByText('pending',{exact:true})).toBeVisible({timeout:15000})
    const {invitationUrl}=await (await fetch(backend+'/__invitation')).json()
    const link=new URL(invitationUrl)
    assert.equal(link.origin,'https://testcraft.example.test')
    const guest=await browser.newPage()
    await guest.goto(app+link.pathname+link.search+'#token_hash=synthetic-invite-token-only')
    await guest.getByRole('button',{name:'Accept invitation'}).click()
    await expect(guest).toHaveURL(app+'/en/settings',{timeout:15000})
    await go(guest,'/users')
    assert.equal(await post(guest,'promote',2),403)
    assert.equal(await post(p,'revoke',5),200)
    await go(p, '/assessment-reviews?status=graded')
    await expect(p.locator('main')).toContainText('Private reviewer reference')
    await capture(p, 'reviews')
    await p.getByText('Open attempt and review history').click()
    await expect(p.locator('main')).toContainText('Review history')
    await expect(p.locator('aside [aria-current="page"]')).toHaveAttribute('href', '/en/admin/assessment-reviews')
    await go(p, '/users?role=admin#directory')
    await choose(p, 'Toggle theme', 'System')
    await choose(p, 'Toggle theme', 'Dark')
    await p.setViewportSize({ width: 768, height: 960 })
    await capture(p, 'tablet')
    await choose(p, 'Switch language', 'العربية')
    await expect(p).toHaveURL(app + '/ar/admin/users?role=admin#directory')
    await p.setViewportSize({ width: 390, height: 870 })
    await capture(p, 'arabic-users')
    await p.getByRole('button', { name: 'قائمة الإدارة' }).click()
    await expect(p.getByRole('dialog')).toBeVisible()
    await capture(p, 'drawer')
    await p.getByRole('dialog').getByText('لوحة الإدارة', { exact: true }).click()
    await expect(p.locator('main h1')).toHaveText('لوحة الإدارة')
    await capture(p, 'arabic-dashboard')
    await p.setViewportSize({ width: 1280, height: 920 })
    for (const [name, path] of [
      ['My Account', '/admin/settings'],
      ['Account Settings', '/settings'],
      ['View Website', '/website'],
    ]) {
      await go(p, '')
      await menu.click()
      await p.getByRole('menuitem', { name, exact: true }).click()
      await expect(p).toHaveURL(app + '/en' + path)
    }
    await go(p, '')
    await menu.click()
    await p.getByRole('menuitem', { name: 'Sign Out' }).click()
    await expect(p).not.toHaveURL(base)
    assert.deepEqual(errors, [])
    console.log('PASS admin access, navigation, localization, themes, reviews, account, responsive layout')
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e, errors)
  process.exitCode = 1
})
