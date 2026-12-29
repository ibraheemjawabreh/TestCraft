import asyncio,edge_tts,json,pathlib
from pathlib import Path
root=Path(__file__).resolve().parents[1]
rows=[]
for line in (root/'source'/'brief.txt').read_text(encoding='utf-8-sig').splitlines():
 if line.startswith('"') and line.endswith('"'):rows.append(line[1:-1])
assert len(rows)==16,len(rows)
async def main():
 for i,ar in enumerate(rows[::2],1):
  ar=ar.replace('تعلّم بالسرعة','تَعَلَّمْ بالسُّرْعَةِ').replace('وضمان','وضمان').replace('ضع مهاراتك','ضَعْ مَهَارَاتِكَ').replace('واكتسب شارات','وَاكْتَسِبْ شَارَاتِ').replace('في رحلتك','في رِحْلَتِكَ').replace('وأربع عشرة وحدة','وَأَرْبَعَ عَشْرَةَ وَحْدَةً').replace('ثمانية وتسعون','ثَمَانِيَةٌ وَتِسْعُونَ').replace('انضم','اِنْضَمّْ').replace('رحلتك','رِحْلَتَكَ').replace('تيست كرافت','تِسْت Craft').replace('لكنك','لكنّك').replace('طوّرتُها','طَوَّرْتُها')
  path=root/'audio'/f'vo{i}.mp3'
  if path.with_suffix('.json').exists():continue
  words=[];path.write_bytes(bytes())
  async for x in edge_tts.Communicate(ar,'ar-SA-HamedNeural',rate='+11%',boundary='WordBoundary').stream():
   if x['type']=='audio':
    with path.open('ab' ) as f:f.write(x['data'])
    main.last=i
   elif x['type']=='WordBoundary':words.append([x['text'],x['offset']/1e7,x['duration']/1e7])
  print(i,path.stat().st_size/6000,len(words),flush=True)
  path.with_suffix('.json').write_text(json.dumps(words,ensure_ascii=False),encoding='utf8')
asyncio.run(main())



