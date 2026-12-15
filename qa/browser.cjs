const { chromium, expect } = require('@playwright/test')
const assert = require('node:assert/strict')
const { owner, register, randomUUID } = require('./register.cjs')
const { sql } = require('./local.cjs')
const app = 'http://localhost:3210'
async function main() {
  const o = await owner(),
    target = await register('qa-browser-' + randomUUID() + '@example.test')
  const id = target.id
  assert.match(id, /^[a-f0-9-]{36}$/)
  sql(
    "insert into lesson_progress(user_id,lesson_id,status,completed_at) select '" +
      id +
      "',id,'completed',now() from lessons limit 1",
  )
  const b = await chromium.launch({ channel: 'chrome' })
  try {
    const page = async (session) => {
      const p = await b.newPage({ viewport: { width: 1280, height: 940 } })
      await p.context().addCookies([
        {
          name: 'sb-127-auth-token',
          value: 'base64-' + Buffer.from(JSON.stringify(session)).toString('base64url'),
          url: app,
        },
      ])
      p.setDefaultTimeout(18000)
      return p
    }
    const p = await page(o.session),
      s = await page(target.session)
    const post = (who, origin = app) =>
      who.request.post(app + '/api/admin/test-accounts', {
        headers: { Origin: origin },
        data: { action: 'preview', operation: 'delete', id },
      })
    assert.equal((await post(s)).status(), 403)
    assert.equal((await post(p, 'https://bad.example.test')).status(), 403)
    await p.goto(app + '/en/admin/users')
    await p.getByRole('link', { name: 'Test Accounts' }).click()
    const panel = p.getByRole('dialog')
    await p.getByText('Create test account', { exact: true }).click()
    await panel.locator('input').fill(randomUUID() + 'Aa!')
    await panel.getByRole('button', { name: 'Create', exact: true }).click()
    await expect(panel).toHaveCount(0)
    await p.getByText('Designate existing account', { exact: true }).click()
    await panel.getByRole('textbox').fill(target.email)
    await panel.getByText('Find learner').click()
    await expect(panel).toContainText(id)
    await panel.getByRole('textbox').fill('TEST ' + id)
    await p.screenshot({ path: '.test-output/qa-designate.png' })
    await panel.getByText('Approve designation').click()
    await expect(panel).toHaveCount(0)
    const row = p.locator('.row').filter({ hasText: target.email })
    await row.getByText('View records').click()
    await expect(panel).toContainText('Completed')
    await p.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)
    await p.screenshot({ path: '.test-output/qa-accounts.png' })
    await row.getByText('Reset learning progress').click()
    const dialog = p.getByRole('dialog')
    await expect(dialog).toContainText('lesson progress', { timeout: 15000 })
    const confirm = dialog.getByRole('button', { name: 'Confirm', exact: true })
    await expect(confirm).toBeDisabled()
    await dialog.getByRole('textbox').fill('RESET')
    await p.screenshot({ path: '.test-output/qa-reset.png' })
    await confirm.click()
    await expect(p.getByRole('status')).toContainText('Progress reset', { timeout: 15000 })
    await p.setViewportSize({ width: 390, height: 844 })
    await p.goto(app + '/ar/admin/users?tab=test-accounts')
    await row.getByText('حذف حساب الاختبار').click()
    await expect(dialog).toContainText('جلسات الدخول', { timeout: 15000 })
    await dialog.getByRole('textbox').fill('DELETE')
    await dialog.getByRole('button', { name: 'تأكيد', exact: true }).scrollIntoViewIfNeeded()
    await p.screenshot({ path: '.test-output/qa-delete.png' })
    await dialog.getByRole('button', { name: 'تأكيد', exact: true }).click()
    await expect(p.getByRole('status')).toContainText('حُذف', { timeout: 15000 })
    await expect(row).toHaveCount(0)
    assert.equal((await post(s)).status(), 401)
    assert.equal(sql("select count(*) from auth.users where id='" + id + "'"), '0')
    console.log('PASS owner UI, student and origin denials, English reset and Arabic mobile deletion')
  } finally {
    await b.close()
  }
}
main().catch((e) => {
  console.error(e.message.slice(0, 500))
  process.exitCode = 1
})
