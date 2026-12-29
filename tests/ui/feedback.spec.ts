import { test, expect } from '@playwright/test'
import { en } from '../../src/i18n/dictionaries/en'
import { ar } from '../../src/i18n/dictionaries/ar'
import { feedbackCopy } from '../../src/lib/feedback/copy'

const nextOrigin = 'http://127.0.0.1:3008'

test.describe.configure({ mode: 'serial' })

test.beforeAll(async ({ request }) => {
  await request.get('/__fixture/reset')
})

test('real Next.js contact, privacy, and feedback redirect routes render in EN/AR and Light/Dark', async ({ page }) => {
  for (const locale of ['en', 'ar'] as const) {
    const dictionary = locale === 'ar' ? ar : en

    // Contact page retains founder email and links to Send Feedback flow
    await page.goto(`${nextOrigin}/${locale}/contact`)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    await expect(page.locator('main')).toContainText('ibraheemjawabra@gmail.com')
    await expect(page.locator('main a[href*="/login?redirectTo="]')).toBeVisible()

    // Privacy page accurately documents platform feedback collection
    await page.goto(`${nextOrigin}/${locale}/privacy`)
    await expect(page.locator('#feedback')).toBeVisible()

    // Theme switching on contact page + mobile width overflow check
    await page.getByRole('button', { name: dictionary.theme.toggleTheme }).click()
    await page.getByRole('menuitemradio', { name: dictionary.theme.dark }).click()
    await expect(page.locator('html')).toHaveClass(/dark/)
    await page.setViewportSize({ width: 390, height: 844 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.getByRole('button', { name: dictionary.theme.toggleTheme }).click()
    await page.getByRole('menuitemradio', { name: dictionary.theme.light }).click()

    // Unauthenticated /feedback redirects cleanly to localized login
    await page.goto(`${nextOrigin}/${locale}/feedback`)
    await expect(page).toHaveURL(new RegExp(`/${locale}/login`))
  }
})

test('FeedbackPortal validates, resists XSS/duplicates/rate-limits, and hides private admin notes across EN/AR/Mobile', async ({ page }) => {
  const copyEn = feedbackCopy('en')
  const copyAr = feedbackCopy('ar')

  // 1. English Desktop: Open FeedbackPortal as learner
  await page.goto('/?view=feedback&role=tester&locale=en')
  await expect(page.getByRole('heading', { name: copyEn.title, exact: true })).toBeVisible()
  await expect(page.getByText(copyEn.myFeedbackEmpty)).toBeVisible()

  const selected = page.getByRole('radio', { checked: true })
  await selected.focus()
  await page.keyboard.press('ArrowRight')
  await expect(selected).toContainText(copyEn.categories.content_error.label)
  await page.keyboard.press('ArrowLeft')
  await expect(selected).toContainText(copyEn.categories.technical_issue.label)

  // Invalid short submission shows validation error
  await page.getByLabel(copyEn.subject).fill('Hi')
  await page.getByLabel(copyEn.description).fill('Short')
  await page.getByRole('button', { name: copyEn.submit, exact: true }).click()
  await expect(page.getByRole('alert')).toContainText(copyEn.errors.validation)

  // Valid submission including XSS payload renders safely as text
  const xssSubject = '<img src=x onerror="window.__xss=1"> Lesson 4 diagram broken'
  const xssDescription = 'The diagram overlaps text on mobile. <script>window.__xss=2</script>'
  await page.getByRole('radio', { name: /Technical Issue/ }).click()
  await page.getByLabel(copyEn.subject).fill(xssSubject)
  await page.getByLabel(copyEn.description).fill(xssDescription)
  await page.getByLabel(copyEn.pageReference).fill('https://example.org/en/lesson?code=hidden#token')
  await page.getByLabel(copyEn.steps).fill('1. Open /en/lesson?code=sample-private-code\n2. Resize to 390px')
  const sent = page.waitForRequest(req => req.method() === 'POST' && req.url().endsWith('/api/feedback'))
  await page.getByRole('button', { name: copyEn.submit, exact: true }).click()

  await expect(page.getByRole('status')).toContainText(copyEn.submittedSuccess)
  expect((await sent).postData()).not.toMatch(/sample-private-code|code=hidden|#token/)
  await expect(page.getByText(xssSubject)).toBeVisible()
  await expect(page.getByText('/en/lesson', { exact: true })).toBeVisible()
  await expect(page.getByText(copyEn.statuses.submitted, { exact: true }).first()).toBeVisible()
  expect(await page.evaluate(() => (window as any).__xss ?? null)).toBeNull()

  // Submitting identical content again is blocked as duplicate
  await page.getByLabel(copyEn.subject).fill(xssSubject)
  await page.getByLabel(copyEn.description).fill(xssDescription)
  await page.getByRole('button', { name: copyEn.submit, exact: true }).click()
  await expect(page.getByRole('alert')).toContainText(copyEn.errors.duplicate)

  // Submit 4 more distinct items (total 5) then verify 6th triggers rate limit
  for (let i = 2; i <= 5; i++) {
    await page.getByLabel(copyEn.subject).fill(`Feedback item #${i}`)
    await page.getByLabel(copyEn.description).fill(`Distinct description payload for feedback item #${i}.`)
    await page.getByRole('button', { name: copyEn.submit, exact: true }).click()
    await expect(page.getByRole('status')).toContainText(copyEn.submittedSuccess)
  }

  await page.getByLabel(copyEn.subject).fill('Sixth rate limited item')
  await page.getByLabel(copyEn.description).fill('This sixth item should hit the per-hour rate limit.')
  await page.getByRole('button', { name: copyEn.submit, exact: true }).click()
  await expect(page.getByRole('alert')).toContainText(copyEn.errors.rate_limited)

  // 2. Admin triages latest feedback: status -> Resolved, priority -> High, public response + private note
  await page.goto('/?view=feedback-admin&role=admin&locale=en')
  await page.getByLabel(copyEn.admin.status).selectOption('resolved')
  await page.getByLabel(copyEn.admin.priority).selectOption('high')
  await page.getByLabel(copyEn.admin.publicResponseTitle, { exact: true }).fill('We updated the layout for mobile screens.')
  await page.getByLabel(copyEn.admin.addInternalNote).fill('SECRET_INTERNAL_NOTE_ONLY_FOR_ADMINS')
  await page.getByRole('button', { name: copyEn.admin.saveChanges, exact: true }).click()

  await expect(page.getByRole('status')).toContainText(copyEn.admin.saved)
  await expect(page.getByText('SECRET_INTERNAL_NOTE_ONLY_FOR_ADMINS')).toBeVisible()
  await expect(page.getByText(copyEn.events.status_changed)).toBeVisible()
  await expect(page.getByText(copyEn.events.priority_changed)).toBeVisible()

  await page.setViewportSize({ width: 768, height: 900 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

  // 3. Learner views My Feedback in Arabic RTL on Mobile 390px:
  // sees Resolved + public response, NEVER sees private internal note or priority!
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/?view=feedback&role=tester&locale=ar')
  await page.locator('html').evaluate(el => el.classList.add('dark'))
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.getByRole('heading', { name: copyAr.title, exact: true })).toBeVisible()
  await expect(page.getByText(copyAr.statuses.resolved, { exact: true }).first()).toBeVisible()
  await expect(page.getByText('We updated the layout for mobile screens.')).toBeVisible()
  await expect(page.locator('body')).not.toContainText('SECRET_INTERNAL_NOTE_ONLY_FOR_ADMINS')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})
