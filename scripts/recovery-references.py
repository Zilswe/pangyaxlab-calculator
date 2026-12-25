"""Targeted repaired-copy parity; never saves an original workbook."""
import openpyxl,pathlib,json,hashlib,argparse,tempfile,subprocess,os
p=argparse.ArgumentParser();p.add_argument('--converted-dir',required=True,type=pathlib.Path);a=p.parse_args()
root=pathlib.Path(tempfile.mkdtemp(prefix='xlab-recovery-reference-'));(root/'in').mkdir();(root/'out').mkdir()
cases=[
 dict(distance=220,height=0,wind=3,angle=60,slope=0,lie=100,screenMultiplier=1),
 dict(distance=160.37,height=-6.25,wind=6,angle=30,slope=-.15,lie=98,screenMultiplier=1.5),
 dict(distance=275.83,height=6,wind=2,angle=75,slope=.15,lie=85,screenMultiplier=1.25),
 dict(distance=224.42,height=-3.41,wind=4,angle=80.9,slope=0,lie=100,screenMultiplier=1.5),
 dict(distance=220,height=-80,wind=9,angle=0,slope=.3,lie=98,screenMultiplier=1),
 dict(distance=220,height=20,wind=7,angle=90,slope=-.3,lie=100,screenMultiplier=1.125),
 dict(distance=300,height=0,wind=0,angle=45,slope=0,lie=100,screenMultiplier=1),
 dict(distance=120.25,height=-20,wind=9,angle=60,slope=0,lie=95,screenMultiplier=1),
]
meta=[]
for book in ['320-8','2-new300']:
 src=a.converted_dir/(book+'.xlsx')
 for i,c in enumerate(cases):
  w=openpyxl.load_workbook(src);s=w['Index' if book=='320-8' else 'Home']
  for cell,value in zip(['B1','B2','B3','B4','B5','B6'],[c[k] for k in ['distance','height','wind','angle','slope']]+[c['lie']/100]):s[cell]=value
  s['B9' if book=='320-8' else 'B25']=c['screenMultiplier']
  fixes={'K3':'=(K2/(B1/186))*0.1'} if book=='320-8' else {'AA19':'=(AA18/(B1/186))*0.1','AB19':'=(AB18/(B1/186))*0.1'}
  original={cell:s[cell].value for cell in fixes}
  for cell,formula in fixes.items():s[cell]=formula
  w.calculation.fullCalcOnLoad=True;w.save(root/'in'/f'{book}-{i}.xlsx');w.close()
  meta.append(dict(book=book,case=i,input=c,patches=fixes,original=original,sourceSha256=hashlib.sha256(src.read_bytes()).hexdigest()))
(root/'cases.json').write_text(json.dumps(meta,indent=2))
env={**os.environ,'XDG_CACHE_HOME':str(root/'cache')}
subprocess.run(['soffice','-env:UserInstallation='+(root/'lo-profile').as_uri(),'--headless','--convert-to','xlsx','--outdir',str(root/'out'),*map(str,sorted((root/'in').glob('*.xlsx')))],check=True,env=env)
print('16 separate repaired copies; originals untouched')

models=sum([json.loads(pathlib.Path('docs/wind-reader/v5/'+n+'.json').read_text()) for n in ['models','extra-models']],[])
rows=[]
for c in meta:
 w=openpyxl.load_workbook(root/'out'/f"{c['book']}-{c['case']}.xlsx",data_only=True)
 ids=['1-9-head'] if c['book']=='320-8' else ['toma328-s30-tail','toma328-s30-head']
 for mid in ids:
  m=next(m for m in models if m['id']==mid);sheet=m.get('sheet','Index')
  rows.append(dict(model=mid,input=c['input'],expected={k:w[sheet][cell].value for k,cell in m['roots'].items()},roots=m['roots'],workbook=c['book']))
 w.close()
output=root/'repaired-copy-references.json'
output.write_text(json.dumps(dict(provenance='Independent LibreOffice recalculation of specifically repaired copies. Inferred wrapper repairs, NOT original Exact or gameplay ground truth.',copies=meta,rows=rows),ensure_ascii=False,indent=2)+'\n')
print(output)
