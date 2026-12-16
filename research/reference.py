"""Recalculate minimal, macro-free copies in LibreOffice, never the originals."""
import json,sys,subprocess,tempfile,openpyxl,collections,os
from pathlib import Path
path=Path(sys.argv[1])
blocks=json.loads((path/'blocks.json').read_text())
models=json.load(open('wind-reader/v4/physics.json'))['models']
tasks=[]
with tempfile.TemporaryDirectory() as t:
 out=Path(t)/'results';out.mkdir()
 groups=collections.defaultdict(list)
 for b in blocks:
  m=models[b['model']]
  groups[m['source']].append(b)
 for group in list(groups.values())[int(os.environ.get('START_GROUP',0)):int(os.environ.get('END_GROUP',len(groups)))]:
  for j in range(3):
   w=openpyxl.Workbook();w.remove(w.active)
   for b in group:
    n=b['model'];m=models[n];iron=m['club']=='6I'
    norm=m['base'] or ([140,150,156] if iron else [230,252,276])[j]
    gauge=norm+(m['card']+10 if m['shot'] in ['toma','spike','dunkPower'] else 0)
    params=dict(normal=norm,distance=[15,35,51][j] if iron else round(gauge*[.87,.92,.89][j],2),elevation=[0,-1.33,1][j],wind=[0,4,2][j],angle=[0,23.5,90][j],terrain=1,slope=0)
    for key,v in b['cells'].items():
     s,a=key.split('!')
     if s not in w.sheetnames:w.create_sheet(s)
     if key in b['inputs']:v=params[b['inputs'][key]]
     if v is not None:w[s][a]=v
    tasks.append([None,n,params,b['roots']])
   w.save(Path(t)/f'{len(tasks)}.xlsx')
   for task in tasks[-len(group):]:task[0]=str(len(tasks))+'.xlsx'
 subprocess.run(['soffice','-env:UserInstallation='+Path(t,'profile').as_uri(),'--headless','--convert-to','xlsx','--outdir',str(out),*map(str,Path(t).glob('*.xlsx'))],check=True)
 rows=[];name=''
 for file,n,params,roots in tasks:
  if name!=file:w=openpyxl.load_workbook(out/file,data_only=True);name=file
  # The front sheet is shared: read actual input cells from the recalculated file.
  # Never pair an earlier proposed input with the final shared B1 value.
  for key,k in blocks[n]['inputs'].items():
   s,a=key.split('!')
   if s in w and w[s][a].value is not None:params[k]=w[s][a].value
  rows.append([n,params,[w[s][a].value for s,a in roots]])
 Path(os.environ.get('REPLAY','research/replay.json')).write_text(json.dumps(rows,separators=(',',':')))
