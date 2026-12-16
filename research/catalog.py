"""Publish reproducible metadata, not original workbooks, cached personal cells or VBA code."""
import json,gzip,sys,collections,hashlib,zipfile,re
from pathlib import Path
root=Path(sys.argv[1]);d=json.loads((root/'inventory.json').read_text())
counts=collections.Counter();maps={};variants=collections.defaultdict(set);files=[]
def hashof(b):return hashlib.sha256(b).hexdigest()
def track(n,b): files.append([n,hashof(b)])
for folder in sys.argv[2:]:
 for p in sorted(Path(folder).rglob('*')):
  if not p.is_file():continue
  track(p.name,p.read_bytes())
  if p.suffix=='.zip':
   with zipfile.ZipFile(p) as z:
    for n in z.namelist():
     if not n.startswith('__MACOSX'):track(n,z.read(n))
for b in d['originals']:
 codes={}
 b['instances']=sum(h==b['sha256'] for n,h in files)
 for i,(sheet,meta) in enumerate(b['sheets'].items()):
  raw=json.load(gzip.open(root/(b['sha256'][:12]+'-'+str(i)+'.json.gz')))
  formula={k:raw['cells'][k][1:] for k in raw['dependencies']}
  codes[sheet]=formula
  for k,v in formula.items():
   counts[v]+=1
   variants[(sheet,k)].add(v)
  meta['modes']=sorted(set(m.upper() for v in raw['cells'].values() if type(v)==str and not v.startswith('=') for m in re.findall(r'(?i)\b(?:[1-9][wi]|tomahawk|toma|spike|backdoor|dunk|beam|cobra|backspin|PW|SW)\b',v)))
  meta['formulaSHA']=hashof(json.dumps(formula,sort_keys=True).encode())
  meta['errorCaches']=sum(str(x).startswith('#') for x in raw['cached'].values())
 maps[b['file']]=codes
exports=[];exportAudit=[]
for f in sorted(root.glob('export-*')):
 r=json.load(gzip.open(f));name=r['source']
 codes={s:{k:v['formula'] for k,v in rows.items() if 'formula' in v} for s,rows in r['sheets'].items()}
 baseline=maps.get(name)
 exp=sum(len(v) for v in codes.values())
 missing=sum(not v for c in codes.values() for v in c.values())
 mismatches=[] if baseline is None else [[s,k] for s,c in codes.items() for k,v in c.items() if v and v!=baseline.get(s,{}).get(k)]
 exportAudit.append(dict(source=name,sheets={s:len(c) for s,c in codes.items()},originalByName=baseline is not None,emptyExpressions=missing,differentExplicitCells=mismatches if baseline is not None else None))
 exports.append([name,exp,None if not baseline else sum(v==baseline.get(s,{}).get(k) for s,c in codes.items() for k,v in c.items())])
summary=dict(exportAudit=exportAudit,originals=len(maps),sheets=sum(map(len,maps.values())),formulas=sum(counts.values()),distinct=len(counts),differentExpressionsAtSameAddress=sum(len(v)>1 for v in variants.values()),exports=exports,files=files)
print({k:v for k,v in summary.items() if k not in ('files','exports','exportAudit')})
print(sum(b['instances'] for b in d['originals']),len(files),sum(n for _,n,_ in exports))
for e in exports:
 if e[2]!=None and e[1]!=e[2]:print(e)
Path('research/catalog.json').write_text(json.dumps(summary,ensure_ascii=False,indent=1))
Path('research/inventory.json').write_text(json.dumps(d,ensure_ascii=False,separators=(',',':')))
# Stable workbook/sheet/cell links for every formula, without publishing private literals.
index={}
for b in d['originals']:
 pages=index[b['sha256']]={}
 for i,s in enumerate(b['sheets']):
  raw=json.load(gzip.open(root/(b['sha256'][:12]+'-'+str(i)+'.json.gz')))
  pages[s]={a:[hashof(raw['cells'][a].encode()),refs] for a,refs in raw['dependencies'].items()}
Path('research/dependencies.json.gz').write_bytes(gzip.compress(json.dumps(index,separators=(',',':')).encode(),mtime=0))
