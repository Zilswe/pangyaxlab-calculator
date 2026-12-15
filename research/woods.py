"""Additional fixed knots; compile only the cell closure for each shot."""
from pathlib import Path
import json,gzip,sys
sys.path.insert(0,'manual-v1/tools')
from extract import compile_cells
root=Path(sys.argv[1])
models=[]
for b in json.load(open(root/'inventory.json'))['originals']:
 if not b['file'].startswith(('286_6 - My','302_8 - My')):continue
 sheets={s:json.load(gzip.open(root/(b['sha256'][:12]+'-'+str(i)+'.json.gz'))) for i,s in enumerate(b['sheets'])}
 book={s:v['cells'] for s,v in sheets.items()}
 def num(s,a):return float(sheets[s]['cached'].get(a,book[s].get(a)))
 for club,shot,cols,offset,limits,pin in [('2W','dunk','IJ',0,['D78','B75'],83),('2W','toma','EF',0,['B43','B39'],47),('3W','toma','EF',7,['B61','B57'],65)]:
  n=int(num('Caliper','H363' if club=='2W' else 'K363'))
  p=int(num('Caliper','I363' if club=='2W' else 'L363'))
  start=(11 if n in [266,246] else 12)+offset
  outputs=[[c+str(start+j) for j in range(4 if shot=='dunk' else 3)] for c in cols]
  pins=['J'+str(pin),'J'+str(pin+1)]
  cells=compile_cells(book,roots=[('Calculadora',k) for row in outputs for k in row]+[('CC',k) for k in pins])
  print(n,p,shot,set(v[1] for v in cells.values() if v[0]=='call'))
  models.append(dict(normal=n,power=p,club=club,shot=shot,outputs=outputs,pins=pins,limits=[num('CC',k) for k in limits],cells=cells,source=b['file']))
Path('wind-reader/v4/woods.json').write_text(json.dumps(models,separators=(',',':')))
# Use the original expressions, not the compiled graph, in a separate Calc process.
import openpyxl,tempfile,subprocess
rows=[]
with tempfile.TemporaryDirectory() as temp:
 out=Path(temp)/'out';out.mkdir()
 for n,src in enumerate(sorted(set(m['source'] for m in models))):
  b=next(b for b in json.load(open(root/'inventory.json'))['originals'] if b['file']==src)
  raw={s:json.load(gzip.open(root/(b['sha256'][:12]+'-'+str(i)+'.json.gz')))['cells'] for i,s in enumerate(b['sheets'])}
  for shot in ['dunk','toma']:
   w=openpyxl.Workbook();w.remove(w.active)
   for s in ['CC','Calculadora','Caliper']:w.create_sheet(s)
   params=[182 if shot=='dunk' else 253,2.2,4,10,0,0,1]
   file=f'{n}{shot}.xlsx'
   for i,m in enumerate(models):
    if src!=m['source'] or m['shot']!=shot:continue
    for k in m['cells']:
     s,a=k.split('!');w[s][a]=raw[s].get(a)
    rows.append([i,file,params])
   for i,x in enumerate(params):w['Calculadora']['B'+str(i+1)]=x
   w.save(Path(temp)/file)
 subprocess.run(['soffice','-env:UserInstallation='+Path(temp,'profile').as_uri(),'--headless','--convert-to','xlsx','--outdir',str(out),*map(str,Path(temp).glob('*.xlsx'))],check=True)
 for r in rows:
  w=openpyxl.load_workbook(out/r[1],data_only=True)
  r[1]=[[w['Calculadora'][k].value for k in c] for c in models[r[0]]['outputs']]
 Path('research/woods-cache.json').write_text(json.dumps(rows))
