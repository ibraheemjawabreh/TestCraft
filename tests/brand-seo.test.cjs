require('../scripts/register-ts.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { siteOrigin, pageUrls } = require('../src/lib/site-url.ts')
const sitemap = require('../src/app/sitemap.ts').default
const robots = require('../src/app/robots.ts').default
const fs = require('node:fs')

test('canonical origins are normalized and previews never supply the host from a request', () => {
  assert.equal(siteOrigin('https://qa.example/'), 'https://qa.example')
  for (const invalid of ['https://user@qa.example','http://example.org','invalid','https://example.org/?key=test','https://example.org/home']) {
    assert.equal(siteOrigin(invalid, 'https://qa.example/'), 'https://qa.example')
  }
  process.env.NETLIFY = 'true'
  process.env.NEXT_PUBLIC_SITE_URL = 'https://learn.example/'
  assert.equal(siteOrigin('http://localhost:3000', 'https://qa.example/'), 'https://qa.example')
  assert.equal(pageUrls('about').ar, 'https://learn.example/ar/about')
  assert.equal(pageUrls('about')['x-default'], pageUrls('about').en)
  const entries = sitemap()
  assert.equal(new Set(entries.map(e => e.url)).size, 10)
  for (const e of entries) {
    assert.match(e.url, /^https:\/\/learn\.example\/(en|ar)(\/(about|privacy|terms|contact))?$/)
    assert.ok(Object.values(e.alternates.languages).includes(e.url))
  }
  if (!process.env.CONTEXT) assert.equal(robots().sitemap, 'https://learn.example/sitemap.xml')
})
test('brand assets have the intended PNG sizes and multi-resolution ICO header', () => {
  for (const [name,w,h] of [['testcraft-social',1200,630],['favicon',96,96],['apple-touch-icon',180,180]]) {
    const image = fs.readFileSync('public/'+name+'.png')
    assert.equal(image.readUInt32BE(16),w)
    assert.equal(image.readUInt32BE(20),h)
  }
  const ico = fs.readFileSync('public/favicon.ico')
  assert.equal(ico.readUInt16LE(2),1)
  assert.deepEqual([ico[6],ico[22],ico[38]],[16,32,48])
})
