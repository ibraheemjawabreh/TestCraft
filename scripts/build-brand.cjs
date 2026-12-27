// Run with node scripts/build-brand.cjs after next build. Uses existing fonts and original artwork.
const fs = require('node:fs')
const { chromium } = require('playwright')
const css = fs.readdirSync('.next/static/css').filter(n => n.endsWith('.css'))
  .map(n => fs.readFileSync('.next/static/css/' + n, 'utf8')).join('')
const data = (mime, file) => 'data:' + mime + ';base64,' + fs.readFileSync(file).toString('base64')
const logo = data('image/png', 'public/TestCraft_logo.png')
function font(name, weight) {
  const face = css.match(/@font-face\{[^}]*\}/g).find(s =>
    s.includes('font-family:' + name + ';') && s.includes('font-weight:' + weight + ';') && /unicode-range:u\+00\?\?/i.test(s))
  const file = face.match(/url\(\/_next\/static\/media\/([^)]+)\)/)[1]
  return '@font-face{font-family:"' + name + '";font-weight:' + weight + ';src:url(' +
    data('font/woff2', '.next/static/media/' + file) + ')}'
}
async function main() {
  const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : undefined })
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
    await page.setContent(`<style>
      ${font('Space Grotesk',700)}${font('Plus Jakarta Sans',500)}
      *{box-sizing:border-box}
      body{margin:0;overflow:hidden;color:#fff9ed;background:radial-gradient(ellipse 495px 490px at 83% 51%,#512d16 0,#291d15 49%,transparent 90%),#181512;font:700 42px "Space Grotesk";letter-spacing:-2px}
      main{position:relative;width:1200px;height:630px;padding:66px 74px}
      main:before{content:"";position:absolute;inset:0;background:radial-gradient(#ffbf7752 1.2px,transparent 1.4px) 0 0/25px 25px;mask-image:linear-gradient(90deg,transparent 46%,#000 95%)}
      b{color:#ffb565;font-weight:inherit}
      h1{margin:81px 0 32px;font-size:70px;letter-spacing:-3.6px;line-height:1.09}
      p{margin:0;color:#e2d4c7;font:500 26px/1.55 "Plus Jakarta Sans";letter-spacing:-0.5px}
      aside{position:absolute;left:740px;top:112px;width:406px;height:406px;border:1px solid #ffb45155;border-radius:50%;display:grid;place-items:center;background:radial-gradient(#331f11,#211a13 65%,#ffbd6309)}
      aside:before,aside:after{content:"";position:absolute;inset:-36px;border:1px solid #ffae5b36;border-radius:50%}
      aside:after{inset:-74px;border-color:#ffae5b1c}
      img{width:316px;filter:drop-shadow(0 8px 24px #ff881f29)}
      i{width:13px;height:13px;background:#ffb45d;box-shadow:0 0 18px #ff902a;border-radius:50%;position:absolute;top:51px;right:54px}
      i+i{top:364px;left:23px;width:9px;height:9px}
    </style><main>Test<b>Craft</b><h1>Software Testing<br><b>&amp; Quality Assurance</b></h1>
    <p>Learn in Arabic and English with hands-on<br>exercises and module assessments.</p>
    <aside><img src="${logo}"><i></i><i></i></aside></main>`)
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: 'public/testcraft-social.png' })
    const sizes = [16,32,48]
    const frames = []
    for (const size of [...sizes,96,180]) {
      await page.setViewportSize({width:size,height:size})
      await page.setContent(`<style>body{margin:0;background:#191512}img{width:100%}</style><img src="${logo}">`)
      const bytes = await page.screenshot()
      if (size === 96) fs.writeFileSync('public/favicon.png', bytes)
      else if (size === 180) fs.writeFileSync('public/apple-touch-icon.png', bytes)
      else frames.push(bytes)
    }
    const head = Buffer.alloc(6 + 16 * sizes.length)
    head.writeUInt16LE(1,2)
    head.writeUInt16LE(sizes.length,4)
    let offset = head.length
    frames.forEach((bytes,i) => {
      const at = 6 + 16 * i
      head[at] = head[at+1] = sizes[i]
      head.writeUInt16LE(1,at+4)
      head.writeUInt16LE(32,at+6)
      head.writeUInt32LE(bytes.length,at+8)
      head.writeUInt32LE(offset,at+12)
      offset += bytes.length
    })
    fs.writeFileSync('public/favicon.ico',Buffer.concat([head,...frames]))
    fs.writeFileSync('public/favicon.svg','<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><image width="96" height="96" href="'+data('image/png','public/favicon.png')+'"/></svg>\n')
  } finally { await browser.close() }
}
main().catch(e => { console.error(e); process.exitCode=1 })
