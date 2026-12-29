const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
const path=require('node:path')
;(async()=>{
const browser=await chromium.launch({channel:process.platform==='win32'?'msedge':undefined})
try{
 for(const [i,concept] of ['minimal','showcase','bold'].entries()){
 for(const [size,width,height] of [['portrait',1080,1350],['landscape',1200,630]]){
 const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1})
 await page.goto(pathToFileURL(path.join(__dirname,'poster.html')).href+'?concept='+concept+'&size='+size)
 await page.evaluate(async()=>{await document.fonts.ready;await Promise.all(Array.from(document.images,img=>img.decode()))})
 const name='0'+(i+1)+'-'+concept+'-'+width+'x'+height+'.png'
 console.log(name,await page.evaluate(()=>Array.from(document.querySelectorAll('header,header span,h1 strong,h2,.stats,.stats small,.paths,footer,.desktop,.phone')).filter(el=>{
  const r=el.getBoundingClientRect()
  return r.x<0||r.y<0||r.right>innerWidth||r.bottom>innerHeight
 }).map(el=>el.className||el.tagName)))
 await page.screenshot({path:path.join(__dirname,name)})
 await page.close()
 }
 }
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
