const fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright'),{spawn}=require('node:child_process')
const root=path.resolve(__dirname,'../..'), assets=path.join(__dirname,'assets')
fs.mkdirSync(assets,{recursive:true})
fs.copyFileSync(path.join(root,'public/TestCraft_logo.png'),assets+'/logo.png')
const css=fs.readdirSync(root+'/.next/static/css').filter(f=>f.endsWith('.css')).map(f=>fs.readFileSync(root+'/.next/static/css/'+f,'utf8')).join('')
for(const [name,weight,file] of [['Space Grotesk',700,'space'],['Plus Jakarta Sans',600,'jakarta']]){
 const face=css.match(/@font-face\{[^}]*\}/g).find(s=>s.includes('font-family:'+name+';')&&s.includes('font-weight:'+weight+';')&&/unicode-range:u\+00\?\?/i.test(s))
 fs.copyFileSync(root+'/.next/static/media/'+face.match(/url\(\/_next\/static\/media\/([^)]+)\)/)[1],assets+'/'+file+'.woff2')
}
const url='http://127.0.0.1:3279/en'
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p','3279'],{cwd:root,windowsHide:true,stdio:'ignore'})
;(async()=>{
 let browser
 try {
 browser=await chromium.launch({channel:process.platform==='win32'?'msedge':undefined})
 for(let i=0;i<40;i++){try{if((await fetch(url+'/login')).ok)break}catch{}await new Promise(r=>setTimeout(r,500))}
 for(const theme of ['dark','light']){
 const page=await browser.newPage({viewport:{width:1400,height:920},deviceScaleFactor:2,reducedMotion:'reduce'})
 await page.addInitScript(s=>localStorage.setItem('theme',s),theme)
 await page.goto(url,{waitUntil:'load',timeout:75000})
 await page.locator('#hero-heading').waitFor()
 await page.evaluate(()=>document.fonts.ready)
 console.log(theme,await page.locator('html').getAttribute('class'),await page.locator('main dl').allTextContents(),await page.locator('#learning-paths h3').allTextContents())
 for(const [file,width,height] of [['desktop',1400,920],['phone',404,856]]){
 await page.setViewportSize({width,height})
 await page.waitForTimeout(450)
 const hero=await page.locator('main section').first().boundingBox()
 console.log(file,hero)
 await page.screenshot({path:assets+'/'+theme+'-'+file+'.png',animations:'disabled',clip:{x:0,y:0,width,height:Math.min(height,Math.floor(hero.y+hero.height-1))}})
 }
 await page.close()
 }
 }finally{await browser?.close();server.kill()}
})().catch(e=>{console.error(e);process.exitCode=1})
