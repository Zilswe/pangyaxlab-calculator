"""Recalculate the existing 2W and 3W formula closures at the 226.18y reference shot."""
import gzip,json,subprocess,openpyxl,sys,tempfile
from pathlib import Path
root=Path(sys.argv[1])
books=json.load(open(root/'inventory.json'))['originals']
models=json.load(open('wind-reader/v4/physics.json'))['models']
blocks=json.load(open(root/'blocks.json'))
out=openpyxl.Workbook();out.remove(out.active)
outputs=[]
def record(name,keys,inputs,roots,id):
 b=next(b for b in books if b['file']==name)
 prefix='c'+str(len(outputs))+'_'
 sheets={k.split('!')[0] for k in keys}
 raw={s:json.load(gzip.open(root/(b['sha256'][:12]+'-'+str(list(b['sheets']).index(s))+'.json.gz')))['cells'] for s in sheets}
 for s in sheets:out.create_sheet(prefix+s)
 for k in keys:
  s,a=k.split('!')
  v=inputs.get(k,raw[s].get(a))
  if isinstance(v,str) and v.startswith('='):
   for sheet in sheets:v=v.replace(sheet+'!',prefix+sheet+'!')
  out[prefix+s][a]=v
 outputs.append((id,[(prefix+s,a) for s,a in roots]))
p=dict(distance=226.18,elevation=-2.5,wind=1,angle=75.8,slope=0,terrain=1)
for i,(m,b) in enumerate(zip(models,blocks)):
 if m['shot']=='toma' and m['club'] in ['2W','3W']:
  record(m['source'],b['cells'],{k:p[v] for k,v in b['inputs'].items()},b['roots'][:4],i)
base='wind-reader/v4/'
lo=json.load(open(base+'calculator-v1.5/280-8-woods.json'))
classic=[(next(b['file'] for b in books if b['file'].startswith('280_8')),lo,[['E12','E13','E14'],['E19','E20','E21']],'classic')]
for i,w in enumerate(json.load(open(base+'woods.json'))):
 if w['shot']=='toma':classic.append((w['source'],w['cells'],[w['outputs'][0]],str(i)))
for name,cells,roots,id in classic:
 for j,rr in enumerate(roots):
  spin='E'+str(int(rr[-1][1:])+1)
  if name.startswith('286_6'):rr=rr+[spin]
  record(name,set(cells)|{'Calculadora!'+a for a in rr},
         {'Calculadora!B'+str(k):v for k,v in enumerate([226.18,-2.5,1,75.8,0,0,1],1)},
         [('Calculadora',a) for a in rr],id+':'+str(j))
work=tempfile.TemporaryDirectory()
path=Path(work.name)
out.save(path/'inputs.xlsx')
subprocess.run(['soffice','-env:UserInstallation='+(path/'lo').as_uri(),'--headless','--convert-to','xlsx','--outdir',str(path/'out'),str(path/'inputs.xlsx')],check=True)
o=openpyxl.load_workbook(path/'out/inputs.xlsx',data_only=True)
Path('research/tomahawk-woods-226.json').write_text(json.dumps([[i,[o[s][a].value for s,a in r]] for i,r in outputs],indent=2)+'\n')
