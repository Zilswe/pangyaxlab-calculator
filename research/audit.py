"""Offline audit: python audit.py PRIVATE_OUTPUT_DIR attachment_root ... (openpyxl, oletools).
Never execute macros or rewrite source archives. Keep expanded cell files private."""
import re,sys,json,io,zipfile,hashlib,collections,gzip
from pathlib import Path
from openpyxl import load_workbook
from openpyxl.utils import get_column_letter
from oletools.olevba import VBA_Parser
from xml.etree import ElementTree as ET
out=Path(sys.argv[1]);out.mkdir(exist_ok=True)
manifest={}; sources={}; exports={}
def digest(b):return hashlib.sha256(b).hexdigest()
def save(name,data):
 with gzip.open(out/(name+'.json.gz'),'wt') as f:json.dump(data,f,ensure_ascii=False,separators=(',',':'),default=str)
def inspect(name,data):
 key=digest(data)
 if key in sources:sources[key]['copies'].append(name);return
 book=load_workbook(io.BytesIO(data),read_only=True,keep_links=False)
 z=zipfile.ZipFile(io.BytesIO(data)); root=ET.fromstring(z.read('xl/workbook.xml'))
 meta=sources[key]=dict(file=name,copies=[],sha256=key,sheets={},names=[(n.attrib,n.text) for n in root.findall('.//{*}definedName')],settings=getattr(root.find('{*}calcPr'),'attrib',{}),links=[p for p in z.namelist() if 'externalLink' in p or 'connections' in p],macros=[])
 if 'xl/vbaProject.bin' in z.namelist():
  parser=VBA_Parser(name,data=data)
  for _,_,module,code in parser.extract_macros():
   meta['macros'].append([module,digest(code.encode()),re.findall(r'(?im)^\s*(?:(?:private|public)\s+)?(?:sub|function)\s+(\w+)',code)])
  parser.close()
 for i,sheet in enumerate(book):
  cells={};labels={};deps={};functions=collections.Counter();ranges=set()
  path=sheet._worksheet_path
  raw=ET.fromstring(z.read(path))
  cached={c.get('r'):c.findtext('{*}v') for c in raw.iterfind('.//{*}c') if c.find('{*}f') is not None}
  sheet.reset_dimensions()
  for row in sheet:
   for c in row:
    if c.value is None:continue
    a=c.coordinate;v=getattr(c.value,'text',c.value)
    cells[a]=v
    if c.data_type=='f' and isinstance(v,str):
     functions.update(re.findall(r'([A-Za-z_.0-9]+)\(',v))
     deps[a]=re.findall(r"(?<![\w.])(?:(?:'[^']+'|[\w.]+)!)?\$?[A-Za-z]{1,3}\$?\d+(?::\$?[A-Za-z]{1,3}\$?\d+)?(?![\w(])",re.sub('"[^"]*"','',v))
     ranges.update(k for k in deps[a] if ':' in k)
    elif isinstance(v,str) and re.search(r'(?i)\b[1-9][wi]\b|dunk|toma|spike|cobra|beam|back.?door|spin|caliper|แรง|ระยะ|power|angle|vento|altura|dist.ncia',v):labels[a]=v[:80]
  refs={r.split('!')[-1].replace('$','') for values in deps.values() for r in values if ':' not in r and '!' not in r}
  summary=dict(state=sheet.sheet_state,cells=len(cells),formulas=len(deps),distinct=len(set(cells[a] for a in deps)),functions=functions,lookupRanges=len(ranges),hiddenRows=len(raw.findall(".//{*}row[@hidden='1']")),hiddenColumns=len(raw.findall(".//{*}col[@hidden='1']")),labels=list(labels.items())[:30],inputCandidates=[a for a in cells if a in refs and a not in deps][:24],outputCandidates=[a for a in deps if a not in refs][:24])
  meta['sheets'][sheet.title]=summary
  save(key[:12]+'-'+str(i),dict(cells=cells,dependencies=deps,cached=cached,ranges=sorted(ranges)))
 book.close();print(name,len(meta['sheets']),flush=True)
for folder in sys.argv[2:]:
 for path in sorted(Path(folder).rglob('*')):
  if path.suffix in ('.xlsx','.xlsm'):inspect(path.name,path.read_bytes())
  if path.suffix!='.zip':continue
  with zipfile.ZipFile(path) as z:
   for n in z.namelist():
    if n.startswith('__MACOSX'):continue
    if n.endswith(('.xlsx','.xlsm')):inspect(n,z.read(n))
    if n.startswith('workbooks/') and n.endswith('.json'):
     src=json.loads(z.read(n));sheets=src['sheets']
     exports[src['source']]={s:sum('formula' in c for c in rows.values()) for s,rows in sheets.items()}
     save('export-'+digest(n.encode())[:12],src)
manifest.update(originals=list(sources.values()),exports=exports)
(out/'inventory.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=1))
