"""Compile sheet-independent arithmetic DAG. Inputs are the private audit artifacts."""
import sys,json,gzip,hashlib,collections
from pathlib import Path
sys.path.insert(0,'manual-v1/tools')
from extract import compile_cells
root=Path(sys.argv[1])
inventory=json.loads((root/'inventory.json').read_text())
nodes=[];memo={};models=[];reject=[];fixtures=[];blocks=[]
def intern(node):
 key=tuple(node)
 if key not in memo:
  memo[key]=len(nodes);nodes.append(node)
 return memo[key]
def compile_graph(book,roots,inputs):
 book={s:dict(c) for s,c in book.items()}
 for k in inputs:
  s,a=k.split("!");book[s][a]=0
 tree=compile_cells(book,roots=roots)
 ids={}
 def cell(k):
  if k in inputs:return intern(['input',inputs[k]])
  if k not in ids:ids[k]=encode(tree[k])
  return ids[k]
 def encode(n):
  t,*a=n
  if t=='value':return intern(['value',a[0] if a[0]!=None else 0])
  if t=='ref':return cell(a[0])
  if t=='range':return intern(['range',len(a[0][0]),*[cell(k) for row in a[0] for k in row]])
  if t=='call':return intern([a[0],*map(encode,a[1])])
  return intern([a[0],*map(encode,a[1:])])
 return [cell(s+'!'+a) for s,a in roots],tree.keys()
for src in sorted(inventory['originals'],key=lambda b:b['file']):
 if 'Tomahawk' not in src['sheets']:continue
 name=src['file'];front=next(iter(src['sheets']))
 raw={s:json.load(gzip.open(root/(src['sha256'][:12]+'-'+str(i)+'.json.gz'))) for i,s in enumerate(src['sheets']) if s in [front,'Dunk Sp20','Tomahawk','Dunk Sp30','Spike','6I']}
 book={s:r['cells'] for s,r in raw.items()}
 def value(s,k):return float(raw[s]['cached'].get(k,book[s].get(k,0)) or 0)
 base=int(value('Dunk Sp20','A1'));total=int(value('Tomahawk','A1'));card=total-base-10
 assert int(name.split('_')[0].split()[1])==base and int(name.split('_')[1].split()[0])==card
 inputs={front+'!B'+str(i+1):k for i,k in enumerate(['distance','elevation','wind','angle','slope','terrain'])}
 configs=[('Tomahawk','toma',7,17+37*i,i) for i in range(3)]+[('Spike','spike',7,17,0)]+[('Dunk Sp20','dunk',20,17+56*i,i) for i in range(3)]+[('Dunk Sp30','dunk',30,17,0),('Tomahawk','toma',30,128,0),('Spike','spike',30,54,0),('Dunk Sp30','dunkPower',30,54,0),('6I','beam',None,0,0)]
 for s,shot,spin,r,i in configs:
  iron=s=='6I';club='6I' if iron else str(i+1)+'W'
  cols='AB' if iron else 'HI'
  roots=[(front,c+str(n)) for c in cols for n in [14,15,16]] if iron else [(s,c+str(n)) for c in cols for n in range(r,r+4)]
  variables=inputs.copy()
  if iron:
   variables[front+'!B13']='normal'
   roots.extend([('6I',a) for a in ['H18','V18','N17','N82']])
  try:
   if not iron:
    assert value(s,'A'+str(r-16))==(base if shot=='dunk' else total)-20*i
    assert all(isinstance(book[s].get(c+str(r)),str) for c in cols)
   codes,keys=compile_graph(book,roots,variables)
  except Exception as err:
   reject.append([name,s,r,repr(err)]);continue
  row=dict(club=club,shot=shot,spin=spin,base=None if iron else base-20*i,card=None if iron else card,source=name,sheet=s if not iron else front,start=r or 14,ids=codes)
  if iron and any(m['ids']==codes for m in models):continue
  models.append(row)
  blocks.append(dict(model=len(models)-1,inputs=variables,roots=roots,cells={k:book[k.split('!')[0]].get(k.split('!')[1]) for k in keys}))
  try:
   conditions=[value(front,'B'+str(j)) for j in range(1,7)]
   fixtures.append([len(models)-1,conditions,value(front,'B13'),[value(x,y) if raw[x]['cached'].get(y,'0')[:1]!='#' else None for x,y in roots]])
  except ValueError:pass
src=next(b for b in inventory['originals'] if b['file'].startswith('Excel 230-276'))
front='My_ChoppeR'
raw={s:json.load(gzip.open(root/(src['sha256'][:12]+'-'+str(i)+'.json.gz'))) for i,s in enumerate(src['sheets'])}
book={s:r['cells'] for s,r in raw.items()}
inputs={front+'!B'+str(i+1):k for i,k in enumerate(['distance','elevation','wind','angle','slope','terrain'])}
inputs[front+'!H11']='normal'
for shot,r,spin in [('toma',17,7),('dunk',54,11)]:
 roots=[('BackDoor',c+str(n)) for c in 'HI' for n in range(r,r+4)]
 codes,keys=compile_graph(book,roots,inputs)
 models.append(dict(club='1W',shot=shot,spin=spin,base=None,card=0,source=src['file'],sheet='BackDoor',start=r,ids=codes))
 blocks.append(dict(model=len(models)-1,inputs=inputs,roots=roots,cells={k:book[k.split('!')[0]].get(k.split('!')[1]) for k in keys}))
 fixtures.append([len(models)-1,[value(front,'B'+str(j)) for j in range(1,7)],value(front,'H11'),[value(x,y) if raw[x]['cached'].get(y,'0')[:1]!='#' else None for x,y in roots]])
print(len(models),len(nodes),collections.Counter(n[0] for n in nodes),len(fixtures),len(reject),reject[:5])
for path,obj in [('wind-reader/v4/physics.json',dict(models=models,nodes=nodes)),('research/caches.json',fixtures),('research/exclusions.json',reject),(root/'blocks.json',blocks)]:
 Path(path).write_text(json.dumps(obj,ensure_ascii=False,separators=(',',':')))
