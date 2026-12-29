import numpy as np, imageio_ffmpeg as ff, subprocess as sp,os,wave,json,math
from pathlib import Path
os.chdir(Path(__file__).resolve().parents[1])
F=ff.get_ffmpeg_exe()
R=48000
dur=[6.2,9.8,10.3,11.3,10.8,7.4,9.6,9.6]
start=np.cumsum([0]+dur).tolist()
lines=[
[(0,"Want to start your journey in software testing|and quality assurance,"),(9,"but don't know where to begin?")],
[(0,"Meet TestCraft, a learning platform I developed"),(7,"to make software testing easier to learn"),(11,"through a combination of theory|and practical experience.")],
[(0,"Start your journey through three|specialized learning paths"),(7,"covering QA foundations,"),(11,"web application testing"),(14,"and API testing.")],
[(0,"Learn at your own pace"),(4,"through structured lessons, practical examples"),(10,"and realistic workplace scenarios,"),(16,"with support for both Arabic and English.")],
[(0,"Put your skills to the test"),(4,"with interactive assessments,"),(9,"and practice designing test cases,"),(14,"writing bug reports"),(17,"and analyzing software issues.")],
[(0,"Track your progress, earn achievement badges"),(5,"and discover how your skills develop"),(8,"throughout your learning journey.")],
[(0,"Three learning paths, fourteen modules,"),(6,"ninety-eight lessons"),(9,"and seventy assessment questions,"),(12,"all in one learning experience.")],
[(0,"And this is just the beginning."),(3,"Join TestCraft today"),(8,"and start developing your skills"),(13,"in software testing and quality assurance.")]]
def decode(f,af,c=1):
 return np.frombuffer(sp.check_output([F,'-loglevel','error','-i',str(f),'-af',af,'-ac',str(c),'-ar',str(R),'-f','f32le','-']),dtype='<f4').reshape(-1,c)
def save(f,a):
 with wave.open(str(f),'wb') as w:
  w.setparams((a.shape[1],2,R,0,'NONE',''));w.writeframes((np.clip(a,-1,1)*32767).astype('<i2').tobytes())
def stamp(t):
 t=round(t*1000);return f'00:{t//60000:02}:{(t//1000)%60:02},{t%1000:03}'
n=R*75
voice=np.zeros((n,1),np.float32)
subs=[];timing=[]
for i,d in enumerate(dur):
 a=json.load(open(f'audio/vo{i+1}.json',encoding='utf8'))
 speed=max(1.03,(sum(a[-1][1:]))/(d-(.74 if i==7 else .39)))
 t=start[i]+.12
 data=decode(f'audio/vo{i+1}.mp3',f'highpass=f=75,atempo={speed},loudnorm=I=-16:LRA=6:TP=-2')
 end=int(start[i+1]*R);begin=round(t*R)
 voice[begin:end]=data[:end-begin] if len(data)>=end-begin else np.pad(data,((0,end-begin-len(data)),(0,0)))
 timing.append([round(t+w[1]/speed,3) for w in a])
 for j,(k,line) in enumerate(lines[i]):
  stop=timing[-1][lines[i][j+1][0]]-.07 if j+1<len(lines[i]) else start[i+1]-(.5 if i==7 else .08)
  subs.append([timing[-1][k]-.06,stop,line])
 print(i+1,round(speed,3),round(np.max(abs(voice[end-3500:end])),4))
save('exports/TestCraft_VoiceOver_AR.wav',voice)
music=decode(next(Path('audio').glob('music-*.wav')),'atempo=0.86,loudnorm=I=-20:TP=-3:LRA=8,afade=t=in:d=0.8,afade=t=out:st=72.8:d=2.2',2)[:n]
music=np.pad(music,((0,n-len(music)),(0,0)))
save('exports/TestCraft_Background_Music.wav',music)
energy=np.abs(voice.reshape(-1,480)).max(axis=1)
duck=np.convolve((np.convolve((energy>.025).astype(float),np.ones(22),'same')>0).astype(float),np.ones(30)/30,'same')
bed=music*np.repeat(.52-.255*duck,480)[:,None]
fx=np.zeros((n,1))
rng=np.random.default_rng(302)
for t in start[1:-1]:
 x=np.arange(int(.46*R))/R
 noise=np.convolve(rng.standard_normal(len(x)),np.ones(32)/32,'same')
 fx[int((t-.23)*R):int((t-.23)*R)+len(x),0]+=.047*noise*np.sin(x*np.pi/.46)**3
for i,t in enumerate([1,6.5,10,19.9,21.9,23.6,28.4,32,35.1,38.7,40.4,42.4,44.6,46.3,50.3,52.6,*[timing[6][k] for k in [0,3,6,9]],67.9]):
 x=np.arange(int(.2*R))/R
 fx[round(t*R):round(t*R)+len(x),0]+=.043*np.sin(2*np.pi*(730+i%3*175)*x)*np.exp(-x*35)*np.minimum(1,x*500)
save('audio/effects.wav',fx)
mix=voice+bed+fx
save('audio/mix.wav',mix*min(1,.86/np.max(abs(mix))))
print('RMS',*[20*np.log10(np.mean(z*z)**.5) for z in (voice,bed,mix)],'peak',np.max(abs(mix)))
json.dump(dict(start=start,words=timing,subs=subs),open('assets/timing.json','w'))
Path('subtitles/TestCraft_Subtitles_EN.srt').write_text(''.join(str(i+1)+'\n'+stamp(a)+' --> '+stamp(b)+'\n'+line.replace('|','\n')+'\n\n' for i,(a,b,line) in enumerate(subs)),encoding='utf8')

