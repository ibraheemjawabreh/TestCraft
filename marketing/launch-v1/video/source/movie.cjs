const {createCanvas,loadImage,GlobalFonts}=require('@napi-rs/canvas'),fs=require('fs'),path=require('path'),{spawn}=require('child_process'),{once}=require('events')
process.chdir(path.resolve(__dirname,'..'))
const {start,subs,words}=require('../assets/timing.json')
const {titles}=require('../assets/verified.json')
const P=process.argv.includes('portrait'),W=P?1080:1920,H=P?1350:1080,X=W/2,Y=P?645:506
const amber='#ffb86f',cream='#fcf7ef',soft='#c7b9aa',ink='#171411',orange='#ff8f31'
GlobalFonts.registerFromPath('assets/space.woff2','Space')
GlobalFonts.registerFromPath('assets/jakarta.woff2','Jak')
const c=createCanvas(W,H),g=c.getContext('2d'),images={}
const clamp=x=>Math.max(0,Math.min(1,x)),ease=x=>{x=clamp(x);return x*x*(3-2*x)},out=x=>1-(1-clamp(x))**4
function group(alpha,fn){if(alpha<=0)return;g.save();g.globalAlpha*=clamp(alpha);fn();g.restore()}
function box(x,y,w,h,r,color,stroke){g.beginPath();g.roundRect(x,y,w,h,r);if(color){g.fillStyle=color;g.fill()}if(stroke){g.strokeStyle=stroke;g.lineWidth=2;g.stroke()}}
function text(s,x,y,size,color=cream,max=W*.91,font='Space',align='center'){
 const ar=/[ء-ي]/.test(s)
 g.font=(ar?'bold ':'')+size+'px '+(ar?'Tahoma':font)
 g.direction=ar?'rtl':'ltr';g.textBaseline='middle';g.textAlign=align;g.fillStyle=color
 const width=g.measureText(s).width
 if(width>max)g.font=(ar?'bold ':'')+Math.floor(size*max/width)+'px '+(ar?'Tahoma':font)
 g.fillText(s,x,y)
}
function img(id,x,y,w){const im=images[id],h=w*im.height/im.width;g.drawImage(im,x-w/2,y-h/2,w,h)}
function panel(id,x,y,w,{ratio,scroll=0,phone=false,computer=false,turn=0}={}){
 const im=images[id],h=ratio?w*ratio:w*im.height/im.width,r=phone?w*.123:Math.min(32,w*.042),edge=phone?w*.043:computer?w*.014:4
 g.save();g.translate(x,y);g.rotate(turn)
 for(let j=5;j>0;j--)box(-w/2-edge-j*5,-h/2-edge+14-j*4,w+2*edge+j*10,h+2*edge+j*9,r+edge+j*4,'#08040113')
 box(-w/2-edge,-h/2-edge,w+edge*2,h+edge*2,r+edge,'#0d0c0b',computer||phone?'#93897e':'#705947')
 box(-w/2,-h/2,w,h,r,'#181512');g.clip()
 const sh=Math.min(im.height,h*im.width/w)
 g.drawImage(im,0,scroll*(im.height-sh),im.width,sh,-w/2,-h/2,w,h)
 g.restore()
 if(computer){
 let grad=g.createLinearGradient(0,y+h/2+edge,0,y+h/2+edge+22);grad.addColorStop(0,'#f4e7d9');grad.addColorStop(.25,'#ada298');grad.addColorStop(1,'#443f3c')
 box(x-w*.56,y+h/2+edge-1,w*1.12,22,10,grad);box(x-w*.085,y+h/2+edge,w*.17,7,4,'#615d5a')}
}
function cursor(x,y,a){group(a,()=>{g.translate(x,y);g.rotate(-.18);g.beginPath();g.moveTo(0,0);for(let [u,v] of [[1,41],[12,30],[20,47],[28,43],[20,27],[36,25]])g.lineTo(u,v);g.closePath();g.strokeStyle='#211915';g.lineWidth=4;g.stroke();g.fillStyle='white';g.fill()})}
const bg=createCanvas(W,H),b=bg.getContext('2d')
b.fillStyle=ink;b.fillRect(0,0,W,H)
const radial=b.createRadialGradient(X,Y,0,X,Y,W*.63);radial.addColorStop(0,'#56321b');radial.addColorStop(.58,'#2b1e15');radial.addColorStop(1,'#171411')
b.fillStyle=radial;b.fillRect(0,0,W,H)
b.fillStyle='#ffcd911e';for(let i=10;i<W;i+=38)for(let j=10;j<H;j+=38)b.fillRect(i,j,2,2)
function brand(t,k){img('logo',P?80:115,73,78);text('TestCraft',P?128:163,76,41,cream,260,'Space','left')
 text('0'+(k+1)+'   /   08',W-(P?58:100),75,26,soft,200,'Space','right')
 box(0,H-6,W*t/75,6,0,amber)}
function headline(s,t){group(out(t*2.6),()=>text(s,X,(P?219:168)+34*(1-out(t*2.6)),P?64:62,amber))}
function rings(t,cx,cy,w){for(let i=1;i<=4;i++){
 const r=w*(.6+.22*i+.025*Math.sin(t*1.7+i)),angle=i*2+t*(i%2?.24:-.19)
 g.beginPath();g.arc(cx,cy,r,0,7);g.strokeStyle='#ffc37928';g.lineWidth=1.6;g.stroke()
 box(cx+Math.cos(angle)*r-5,cy+Math.sin(angle)*r-5,10,10,5,amber)}}
function caption(t){
 const sub=subs.find(([a,z])=>t>=a&&t<z)
 if(!sub)return
 const lines=sub[2].split('|')
 if(P&&lines.length===1&&lines[0].length>35){
 let l=lines[0],i=l.indexOf(' ',Math.floor(l.length/2)-3)
 lines.splice(0,1,l.slice(0,i),l.slice(i+1))}
 const sz=P?39:42
 g.font=sz+'px Jak'
 const w=Math.min(W*.92,Math.max(...lines.map(l=>g.measureText(l).width))+80),y=H-(P?137:109)
 box(X-w/2,y-lines.length*29-14,w,lines.length*58+28,19,'#0d0b09f2')
 lines.forEach((s,i)=>text(s,X,y+(i-(lines.length-1)/2)*55,sz,'white',w-45,'Jak'))
}
function draw(t,thumbnail=false){
 g.reset();g.imageSmoothingQuality="low";g.drawImage(bg,0,0)
 let k=start.findLastIndex(x=>x<=t),u=t-start[k],d=start[k+1]-start[k],v=u/d
 if(k!==7)brand(t,k)
 if(k===0){
 rings(t,X,Y+90,540)
 const glow=out(u/1.15)
 group(glow,()=>{
 text('من أين تبدأ رحلتك',X,(P?275:232)+50*(1-glow),P?84:94)
 group(out((u-.55)/.75),()=>text('في عالم الـ QA؟',X,P?396:355,98,amber))
 })
 const a=out((u-.9)/1.2)
 group(a,()=>{panel('dark-desktop',X-32,(P?817:658)+220*(1-a),(P?798:694)*(1+.06*v),{computer:true})
 panel('light-phone',X+(P?324:350),(P?884:690)+290*(1-a),P?211:172,{phone:true})})
 }else if(k===1){
 const m=ease((u-1.4)/1.2)
 group(1-m,()=>{rings(u,X,Y,310);img('logo',X,Y-110,320+42*out(u));text('تعرّف على TestCraft',X,Y+165,80,cream)})
 group(m,()=>{const w=(P?930:1170)*(1+.047*v)
 panel('website',X,Y+(P?5:0)+210*(1-m),w,{computer:!P,ratio:P?.92:.59,scroll:.383*ease((u-3.6)/5.4)})
 })
 }else if(k===2){
 headline('ثلاثة مسارات تعليمية',u)
 const cut=[words[k][8],words[k][11],words[k][14]]
 const pos=cut.reduce((p,x,i)=>p+(i?ease((t-x+.32)/.64):0),0)
 const large=ease((u-2.45)/1.35)
 for(let i=0;i<3;i++){
 const scale=out((u-i*.23)/.8),delta=i-pos
 const w=(P?325:475)+large*((P?768:680)-(P?325:475))-Math.min(1,Math.abs(delta))*large*135
 const x=(1-large)*(P?X+(i-1)*243:X+(i-1)*531)+large*(X+delta*(P?855:824))
 const y=(P?686:538)+(1-large)*(P?(i-1)*226:0)+80*(1-scale)
 group(scale*(1-large*.69*Math.min(1,Math.abs(delta))),()=>panel('path'+i,x,y,w,{turn:(1-large)*(i-1)*.04}))
 }
 if(large>.85){const i=Math.round(pos);text(titles[i],X,P?1080:870,46,cream)}
 }else if(k===3){
 headline('تعلّم بالأسلوب الذي يناسبك',u)
 const cuts=[0,2.08,5.12,7.96],i=cuts.findLastIndex(x=>x<=u),a=out((u-cuts[i])/.48)
 const id=['modules','english','activity','arabic'][i]
 const w=(P?927:[885,1090,1040,1050][i])*(.96+.04*a),y=P?694:550
 group(a,()=>{panel(id,X+(1-a)*150,y,w,{ratio:i%2?(P?.8:.596):undefined,scroll:i%2?.118*ease((u-cuts[i]-.3)/2.7):0})
 if(!i)cursor(X+w*(.12-.33*ease(u/1.55)),y+w*(-.17+.30*ease(u/1.55)),ease(u/.4))
 if(i===2)cursor(X-.32*w+65*Math.sin(u),y+15,a)
 })
 }else if(k===4){
 headline('اختبر مهاراتك',u)
 const cuts=[0,1.13,2.21,3.38,4.47,6.81,8.83],order=[0,1,2,3,5,6,4],j=cuts.findLastIndex(x=>x<=u),i=order[j],q=u-cuts[j],a=out(q/.29)
 const w=(P?912:750)*(1+.023*q),y=P?681:542
 let name=i===2&&q>.74?'moved':i>=5&&q>.82?'entry'+i:'task'+i
 group(a,()=>{panel(name,X+95*(1-a),y,w)
 const p=ease(q/.75),cx=X+w*(.21+p*((i===2?.382:-.23)-.21)),cy=y+w*(-.28+.3*p)
 cursor(cx,cy,.96)
 if(q>.72&&q<1.15){g.strokeStyle='#ffbf72';g.lineWidth=3;g.beginPath();g.arc(cx,cy,36*ease((q-.72)/.43),0,7);g.stroke()}
 })
 if(!P){const labels=['Single choice','Matching','Ordering','Categorization','Test cases','Bug reports','Scenarios']
 for(let z=0;z<7;z++){const x=z<4?255:1665,yy=395+(z%4)*111;group(z===j?1:.45,()=>text(labels[z],x,yy,33,z===j?amber:cream,415))}
 }
 }else if(k===5){
 headline('تابع تقدّمك واحتفل بإنجازاتك',u)
 const y=P?684:542
 if(u<2.25)panel('home',X,y,(P?953:840)*(1+.036*u))
 else if(u<4.51){const a=out((u-2.25)/.48)
 group(a,()=>{text('35 / 98',X,y-223,114,amber)
 panel('badges',X,y+92+(1-a)*130,P?979:1450)})}
 else {const a=out((u-4.51)/1.5)
 text(Math.round(35*a)+' / 98',X,y-162,122,cream)
 box(X-W*.32,y-51,W*.64,16,8,'#62452e')
 box(X-W*.32,y-51,W*.64*35/98*a,16,8,amber)
 panel('progress',X,y+158,P?965:1370)}
 }else if(k===6){
 const numbers=[3,14,98,70],labels=['مسارات تعليمية','وحدة تعليمية','درسًا','سؤالًا تقييميًا']
 for(let i=0;i<4;i++){
 const delay=words[k][[0,3,6,9][i]]-.13,a=out((t-delay)/.84)
 const x=X+(i%2?-.5:.5)*(P?468:685),y=Y+(i<2?-.5:.5)*(P?398:330)
 box(x-(P?219:327),y-(P?174:148),P?438:654,P?348:296,30,a?'#271e17':'#211b16',a?'#966033':'#49382b')
 group(a,()=>{text(String(Math.round(numbers[i]*a)),x,y-39+40*(1-a),P?158:149,amber);text(labels[i],x,y+85,P?44:47)})}
 }else{
 rings(u,X,Y-120,410)
 let a=out(u/.95)
 group(a,()=>{img('logo',X,Y-257+55*(1-a),P?307:274)
 text('TestCraft',X,Y-31,P?146:136)
 text('v1.0',X,Y+81,50,amber)})
 group(out((u-1)/.65),()=>text('تعلّم. تدرّب. تطوّر.',X,Y+173,55))
 group(out((u-2.45)/.65),()=>{box(X-369,Y+245,738,92,46,amber)
 text('https://testcraftt.netlify.app',X,Y+292,46,ink,676)
 text('ابدأ رحلتك الآن',X,Y+(P?397:376),P?44:38,cream)})
 }
 if(!thumbnail)caption(t)
 for(const cut of start.slice(1,-1)){
 const z=(t-cut+.22)/.44
 if(z>=0&&z<=1){let width=W*1.5,xx=(W+width+H*.16)*ease(z)-width;g.save();g.transform(1,0,-.16,1,0,0);g.fillStyle=amber;g.fillRect(xx,0,width,H);g.fillStyle='#302218';g.fillRect(xx+52,0,width-124,H);g.setTransform(1,0,0,1,0,0);img('logo',xx+width/2-H*.08,H*.5,146);g.restore()}}
}
async function main(){
for(const dir of ['assets','footage'])for(const file of fs.readdirSync(dir).filter(f=>f.endsWith('.png')&&!/proof|check/.test(f)))images[file.slice(0,-4)]=await loadImage(dir+'/'+file)
const label=P?'Portrait':'Landscape'
if(process.argv.includes('preview')){
const sheet=createCanvas(4*360,4* (P?450:203)),z=sheet.getContext('2d')
;[3,7.3,10.8,15.6,21,27.6,30,33,36,41,44.4,49.4,51.8,54,64,72].forEach((t,i)=>{draw(t);z.drawImage(c,i%4*360,Math.floor(i/4)*(P?450:203),360,P?450:203)})
sheet.savePng('assets/check'+label+'.png')
return}
if(!P){draw(3.7,true);text('TestCraft   /   v1.0',X,H-85,62,amber);c.savePng('exports/TestCraft_Thumbnail.png')}
const F=process.env.FFMPEG||require('child_process').execFileSync('.venv/Scripts/python.exe',['-c','import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())']).toString().trim()
const ff=spawn(F,['-loglevel','error','-y','-f','rawvideo','-pixel_format','rgba','-video_size',W+'x'+H,'-framerate','30','-i','pipe:0','-i','audio/mix.wav','-c:v','libx264','-threads','5','-preset','veryfast','-crf','16','-pix_fmt','yuv420p','-c:a','aac','-b:a','224k','-movflags','+faststart','exports/TestCraft_Launch_'+label+'.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
const done=once(ff,'close')
for(let i=0;i<2250;i++){draw(i/30);if(!ff.stdin.write(c.data()))await once(ff.stdin,'drain');if(i%150===0)console.log(label,i,new Date().toISOString())}
ff.stdin.end();if((await done)[0])throw Error('Encoding failed')
}
main().catch(e=>{console.error(e);process.exitCode=1})

