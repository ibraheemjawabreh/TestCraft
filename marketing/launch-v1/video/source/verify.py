import subprocess as sp, json,os, re, wave
from pathlib import Path
import imageio_ffmpeg, numpy as np
from PIL import Image,ImageStat
os.chdir(Path(__file__).resolve().parents[1])
ff=imageio_ffmpeg.get_ffmpeg_exe()
probe='node_modules/@ffprobe-installer/win32-x64/ffprobe.exe'
timing=json.load(open('assets/timing.json'))
subs=timing['subs']
assert all(0<=a<b<=75 and len(line.split('|'))<=2 and (not i or a>=subs[i-1][1]) for i,(a,b,line) in enumerate(subs))
assert len(Path('subtitles/TestCraft_Subtitles_EN.srt').read_text().strip().split('\n\n'))==len(subs)
assert Image.open('exports/TestCraft_Thumbnail.png').size==(1920,1080)
report={}
for f in Path('exports').glob('*.wav'):
 with wave.open(str(f)) as w:
  assert w.getnframes()/w.getframerate()==75
  x=np.frombuffer(w.readframes(w.getnframes()),np.int16)/32768
  report[f.name]=dict(rms=float(10*np.log10(np.mean(x*x))),peak=float(abs(x).max()))
for mode,w,h in [('Landscape',1920,1080),('Portrait',1080,1350)]:
 f='exports/TestCraft_Launch_'+mode+'.mp4'
 streams=json.loads(sp.check_output([probe,'-v','error','-show_streams','-of','json',f]))['streams']
 v,a=streams
 assert v['codec_name']=='h264' and (v['width'],v['height'])==(w,h) and v['avg_frame_rate']=='30/1' and int(v['nb_frames'])==2250
 assert a['codec_name']=='aac' and abs(float(v['duration'])-float(a['duration']))<.04
 with open(f,'rb') as inp:
  first=inp.read(256)
  assert b'moov' in first
 check=sp.run([ff,'-hide_banner','-xerror','-threads','3','-i',f,'-vf','blackdetect=d=0.05:pix_th=0.02','-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True)
 if check.returncode:raise Exception(check.stderr[-500:])
 assert 'black_start' not in check.stderr
 summary=check.stderr.split('Summary:')[-1]
 report[mode]=dict(width=w,height=h,duration=v['duration'],audio_duration=a['duration'],frames=v['nb_frames'],fps=v['avg_frame_rate'],audio=a['codec_name'],video=v['codec_name'],mix=summary)
 print(mode,report[mode],flush=True)
 times=[3,7.15,13,18,20.6,22.6,25,27.5,30,33,36,38.4,39.3,40.7,41.7,43.5,45.7,47.6,49.5,51.6,54,64,67,72]
 expr='+'.join('eq(n\\,'+str(round(t*30))+')' for t in times)
 sp.run([ff,'-loglevel','error','-y','-threads','3','-i',f,'-vf','select='+expr+',scale=340:-1,tile=4x6','-frames:v','1','assets/qa'+mode+'.png'],check=True)
sp.run([ff,'-loglevel','error','-y','-i',f,'-vn','-af','highpass=f=300,lowpass=f=6000','-ac','1','-ar','16000','assets/phone-test.wav'],check=True)
Path('exports/verification.json').write_text(json.dumps(report,indent=2))
