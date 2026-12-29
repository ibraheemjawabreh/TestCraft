const fs=require('fs'),path=require('path'),{chromium}=require('playwright'),{spawn}=require('child_process')
process.chdir(path.resolve(__dirname,'..'))
const root=path.resolve('../../..'),url='http://127.0.0.1:3284/en'
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p','3284'],{cwd:root,windowsHide:true,stdio:'ignore'})
;(async()=>{
let browser
try{
browser=await chromium.launch({channel:'msedge'})
for(let i=0;i<60;i++){try{if((await fetch(url+'/login')).ok)break}catch{}await new Promise(r=>setTimeout(r,400))}
const p=await browser.newPage({viewport:{width:1370,height:860},deviceScaleFactor:1.5,reducedMotion:'reduce'})
await p.addInitScript(()=>localStorage.setItem('theme','dark'))
await p.goto(url,{waitUntil:'load',timeout:90000})
await p.evaluate(()=>document.fonts.ready)
const stats=await p.locator('main dl dd').allTextContents()
const titles=await p.locator('#learning-paths h3').allTextContents()
const counts=await p.locator('#learning-paths article ul').allTextContents()
console.log(stats,titles,counts)
if(stats.join()!= '3,14,98,14,70'||titles.length!==3)throw Error('Review live statistics')
fs.writeFileSync('assets/verified.json',JSON.stringify({stats,titles,counts}))
await p.screenshot({path:'footage/website.png',animations:'disabled',fullPage:true})
for(let i=0;i<3;i++)await p.locator('#learning-paths article').nth(i).screenshot({path:'footage/path'+i+'.png'})
await p.close()
const demo={paths:titles.map((title_en,id)=>{const [modules,total]=counts[id].match(/\d+/g).map(Number);return {id,title_en,modules,total,completed:[21,7,7][id],completed_modules:[3,1,1][id]}})}
for(const l of ['ar','en'])demo[l]=fs.readFileSync(root+'/content/lessons/severity-vs-priority.'+l+'.md','utf8')
const bundle=await require('esbuild').build({entryPoints:['source/demo.tsx'],write:false,bundle:true,jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},alias:{'@':root+'/src'},plugins:[{name:'router',setup(b){b.onResolve({filter:/^next\/(navigation|link)$/},a=>({path:a.path,namespace:'router'}));b.onLoad({filter:/.*/,namespace:'router'},a=>({contents:a.path==='next/link'?'import React from "react";export default function Link({prefetch,...p}){return React.createElement("a",p)}':'export function useRouter(){return {}}',resolveDir:root}))}}]})
const q=await browser.newPage({viewport:{width:800,height:700},deviceScaleFactor:2})
q.on('pageerror',e=>console.log(e.message))
await q.route('**/*',route=>route.request().url().endsWith('/preview')?route.fulfill({contentType:'text/html',body:'<!doctype html><div id="app"></div>'}):route.abort())
await q.goto('http://127.0.0.1:3284/preview')
const css=fs.readdirSync(root+'/.next/static/css').map(f=>fs.readFileSync(root+'/.next/static/css/'+f,'utf8')).join('\n')
await q.addStyleTag({content:css+' body{background:hsl(var(--background));color:hsl(var(--foreground));font-family:Segoe UI,Tahoma,sans-serif}html{--font-syne:Segoe UI;--font-plus-jakarta:Segoe UI}'})
await q.evaluate(d=>window.demo=d,demo)
await q.addScriptTag({content:bundle.outputFiles[0].text})
const snap=async(name,el=q.locator('main'))=>{await q.waitForTimeout(200);await el.screenshot({path:'footage/'+name+'.png',timeout:8000})}
for(const view of ['modules','english','activity','arabic','home','progress','badges','tasks']){
await q.setViewportSize({width:['home','progress','badges'].includes(view)?1110:740,height:780})
await q.evaluate(v=>window.show(v),view)
await q.waitForTimeout(350)
console.log(view,(await q.locator('body').innerText()).slice(0,48))
if(view==='progress')await snap(view,q.locator('section[aria-labelledby="path-progress-heading"]'))
else if(view==='tasks'){
 for(let i=0;i<7;i++){
 await q.locator('nav button').nth(i).click()
 await snap('task'+i)
 if(i===2){await q.locator('fieldset button').nth(1).click();await snap('moved')}
 if(i>=5){await q.locator('textarea').fill(i===5?'Test case ID: TC-01':'Title: Cart contents');await snap('entry'+i)}
 }
}else await snap(view)
}
}finally{await browser?.close();server.kill()}
})().catch(e=>{console.error(e);process.exitCode=1})
