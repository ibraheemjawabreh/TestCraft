import { test, expect } from '@playwright/test'
import { siteConfig } from '../../src/config/site'
import { ar } from '../../src/i18n/dictionaries/ar'
import { en } from '../../src/i18n/dictionaries/en'

const origin = 'http://127.0.0.1:3008'
const routes = ['about', 'contact', 'privacy', 'terms']
for (const locale of ['en', 'ar'] as const) {
  const dictionary = locale === 'ar' ? ar : en
  const prefix = '/' + locale
  for (const route of routes) {
    test('public ' + locale + '/' + route + ' supports themes, navigation and narrow screens', async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', error => errors.push(error.message))
      page.on('console', entry => {
        if (entry.type() === 'error' && /hydrat|React error/i.test(entry.text())) errors.push(entry.text())
      })
      const url = origin + prefix + '/' + route
      const response = await page.goto(url)
      expect(response?.status()).toBe(200)
      await expect(page).toHaveURL(url)
      const html = page.locator('html')
      await expect(html).toHaveAttribute('dir',locale === 'ar' ? 'rtl' : 'ltr')
      await expect(html).toHaveAttribute('lang',locale)
      const main = page.getByRole('main')
      const title = main.getByRole('heading',{level:1})
      await expect(title).toHaveCount(1)
      expect(await page.title()).toContain(await title.innerText())
      await expect(page.locator('meta[name="description"]')).toHaveAttribute('content',/.{40}/)
      await expect(main).not.toContainText('MVP')
      await page.keyboard.press('Tab')
      await expect(page.locator('a[href="#marketing-main"]')).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(main).toBeFocused()
      for (const theme of ['dark','light'] as const) {
        if (theme === 'light') {
          await page.getByRole('button',{name:dictionary.theme.toggleTheme}).click()
          await page.getByRole('menuitemradio',{name:dictionary.theme.light}).click()
        }
        await expect(html).toHaveClass(new RegExp(theme))
        for (const width of [1366,768,521,431,360,320]) {
          await page.setViewportSize({width,height:850})
          expect(await page.evaluate(() => document.documentElement.scrollWidth),theme + ' width ' + width).toBeLessThanOrEqual(width)
          await expect(title).toBeVisible()
          const gap = await page.getByRole('banner').evaluate(header => {
            const logo = header.querySelector('a img')!.getBoundingClientRect()
            const controls = header.querySelector('button')!.getBoundingClientRect()
            return Math.max(controls.left - logo.right, logo.left - controls.right)
          })
          expect(gap, 'logo and language control at ' + width).toBeGreaterThanOrEqual(0)
        }
      }
      const footer = page.getByRole('contentinfo')
      for (const slug of routes) await expect(footer.locator('a[href="' + prefix + '/' + slug + '"]')).toHaveCount(1)
      const links = await page.locator('a').evaluateAll(anchors => anchors.map(a => ({href:a.getAttribute('href'),label:a.getAttribute('aria-label') || a.textContent?.trim()})))
      for (const link of links) {
        expect(link.label).toBeTruthy()
        expect(link.href).toBeTruthy()
        const href = link.href || ''
        if (href.startsWith('#')) await expect(page.locator(href)).toHaveCount(1)
        else if (href.startsWith('mailto:')) expect(new URL(href).pathname).toBe(siteConfig.creator.email)
        else if (href.startsWith('https:')) expect([siteConfig.creator.linkedin,siteConfig.creator.github]).toContain(href)
        else expect(['', '#learning-paths','/login','/login?redirectTo='+encodeURIComponent(prefix+'/feedback'),'/register','/privacy#requests',...routes.map(s => '/'+s)].map(s => prefix+s)).toContain(href)
      }
      if (route === 'contact') {
        const subjects = links.filter(l => l.href?.includes('?subject=')).map(l => new URL(l.href!).searchParams.get('subject'))
        expect(new Set(subjects).size).toBe(5)
        expect(subjects.every(v => v?.startsWith('TestCraft — '))).toBeTruthy()
        await main.locator('a[href$="#requests"]').click()
        await expect(page.locator('#requests')).toBeInViewport()
      } else if (route === 'terms' || route === 'privacy') {
        await main.locator('aside nav a').first().click()
        await expect(main.locator('section[id]').first()).toBeInViewport()
      } else {
        const counts = await main.locator('dl dd').allTextContents()
        if (!counts.length) await expect(main.getByRole('status')).toBeVisible()
        await main.locator('a[href$="#learning-paths"]').click()
        await expect(page.locator('#learning-paths')).toBeInViewport()
        if (counts.length) {
          expect(counts).toHaveLength(4)
          for (const [index, key] of ['paths','modules','lessons','assessments'].entries()) {
            await expect(page.locator('[data-stat="' + key + '"]')).toHaveText(counts[index])
          }
        }
      }
      expect(errors).toEqual([])
    })
  }

  test('public footer, registration and locale switch ' + locale, async ({page}) => {
    await page.goto(origin + prefix)
    for (const slug of routes) {
      await page.locator('footer a[href="' + prefix + '/' + slug + '"]').click()
      await expect(page).toHaveURL(origin + prefix + '/' + slug)
    }
    await page.locator('header nav a[href$="/about"]').click()
    await expect(page).toHaveURL(origin + prefix + '/about')
    await page.getByRole('button',{name:dictionary.language.switchLanguage}).click()
    await page.getByRole('menuitemradio',{name:locale === 'ar' ? 'English' : 'العربية'}).click()
    await expect(page).toHaveURL(origin + (locale === 'ar' ? '/en/about' : '/ar/about'))
    await page.goto(origin + prefix + '/register')
    for (const slug of ['privacy','terms']) {
      const link = page.locator('form a[href="' + prefix + '/' + slug + '"]')
      await expect(link).toBeVisible()
      await expect(link).toHaveText(slug === 'terms' ? dictionary.footer.terms : dictionary.footer.privacyPolicy)
    }
  })
}
