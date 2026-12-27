import { expect, test } from '@playwright/test'

const app = 'http://127.0.0.1:3008'
const routes = ['', '/about', '/contact', '/privacy', '/terms']
const locales = ['ar', 'en']
test('sitemap, crawler metadata and canonical URLs agree for every public page', async ({ request, page }) => {
  test.setTimeout(100000)
  const robots = await request.get(app + '/robots.txt', { maxRedirects: 0 })
  expect(robots.status()).toBe(200)
  const text = await robots.text()
  expect(text).toContain('Disallow: /api/')
  const origin = text.match(/Sitemap: (\S+)\/sitemap\.xml/)?.[1]
  expect(origin).toBeTruthy()
  const sitemap = await request.get(app + '/sitemap.xml', { maxRedirects: 0 })
  expect(sitemap.status()).toBe(200)
  const xml = await sitemap.text()
  expect(xml.match(/<loc>/g)).toHaveLength(10)
  const titles = new Set(), descriptions = new Set()
  for (const locale of locales) {
    for (const route of routes) {
      const path = '/' + locale + route
      const canonical = origin + path
      expect(xml).toContain('<loc>' + canonical + '</loc>')
      const response = await request.get(app + path + '?utm_source=qa', { headers: { 'User-Agent': 'LinkedInBot/1.0' } })
      expect(response.status()).toBe(200)
      const html = await response.text()
      const head = html.split('</head>')[0]
      expect(head).toContain('property="og:image"')
      await page.setContent(head.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<link[^>]+(?:stylesheet|preload)[^>]*>/gi, '') + '</head><body></body></html>')
      const title = await page.title()
      const description = await page.locator('meta[name="description"]').getAttribute('content')
      expect(title).toContain('TestCraft')
      titles.add(title)
      descriptions.add(description)
      expect(description?.length).toBeGreaterThan(40)
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', canonical)
      for (const lang of [...locales, 'x-default']) {
        await expect(page.locator('link[hreflang="' + lang + '"]')).toHaveAttribute('href', origin + '/' + (lang === 'ar' ? 'ar' : 'en') + route)
      }
      const tags = {
        'og:title': title, 'og:description': description!, 'og:url': canonical,
        'og:image': origin + '/testcraft-social.png', 'og:image:width':'1200','og:image:height':'630',
        'twitter:card':'summary_large_image','twitter:image':origin + '/testcraft-social.png',
        robots: 'index, follow',
      }
      for (const [key,value] of Object.entries(tags)) {
        await expect(page.locator('meta[' + (key.startsWith('og:') ? 'property' : 'name') + '="' + key + '"]')).toHaveAttribute('content',value)
      }
      if (!route) expect(html).toContain('"@type":"WebSite"')
    }
  }
  expect(titles.size).toBe(10)
  expect(descriptions.size).toBe(10)
})

test('private routes, sign-in pages and assessment API stay out of indexes', async ({ request, page }) => {
  for (const locale of locales) {
    for (const path of ['academy/assessments','admin','settings','feedback','learning-paths','profile']) {
      const response = await request.get(app + '/' + locale + '/' + path, { maxRedirects: 0, headers:{'User-Agent':'Googlebot'} })
      expect(response.headers()['x-robots-tag'],path).toBe('noindex, nofollow')
      expect(response.headers().location ?? await response.text()).toContain('/' + locale + '/login')
    }
    await page.goto(app + '/' + locale + '/login')
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0)
    for (const mode of ['light','dark']) {
      await page.locator('html').evaluate((el,theme) => {
        el.classList.remove('light','dark')
        el.classList.add(theme)
      },mode)
      const logo = page.locator('header img').first()
      await expect(logo).toBeVisible()
      await expect.poll(() => logo.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
      await logo.screenshot({path:'.test-output/logo-' + locale + '-' + mode + '.png'})
    }
  }
  const result = await request.get(app + '/api/assessments')
  expect(result.headers()['x-robots-tag']).toContain('noindex')
  expect(result.status()).toBe(401)
})

test('favicon and social artwork are served directly as images', async ({request}) => {
  for (const file of ['favicon.ico','favicon.png','favicon.svg','apple-touch-icon.png','testcraft-social.png']) {
    const res = await request.get(app + '/' + file,{maxRedirects:0})
    expect(res.status()).toBe(200)
    expect(res.headers()['content-type']).toMatch(/^image\//)
    if (file === 'testcraft-social.png') {
      const bytes = await res.body()
      expect([bytes.readUInt32BE(16),bytes.readUInt32BE(20)]).toEqual([1200,630])
    }
  }
})
