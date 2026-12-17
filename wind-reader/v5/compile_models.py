"""Compile output dependency closures using the existing Formula Map."""
import sys,json,gzip,importlib.util,openpyxl
from openpyxl.utils import get_column_letter as col
spec=importlib.util.spec_from_file_location('extract','manual-v1/tools/extract.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
w=openpyxl.load_workbook(sys.argv[1],data_only=False)
sheets={s.title:{c.coordinate:c.value for row in s for c in row if c.value is not None and c.data_type!='f'} for s in w}
source=json.load(gzip.open('wind-reader/v5/workbook-source-map.json.gz','rt'))[0]
for sheet in source['sheets']:
 for c in sheet['formulas']:sheets[sheet['name']][c['cell']]=c['formula']
models=[]
for row in [1,9,17,25]:
 for column in [5,9,13,17,21]:
  label=w['Index'].cell(row,column).value
  if not label:continue
  for side,offset in [('tail',1),('head',2)]:
   fields=['pbScreen','aimScreen','percent','caliper','spin','hwi']
   roots={key:f'{col(column+offset)}{row+i+1}' for i,key in enumerate(fields)}
   model=dict(id=f'{row}-{column}-{side}',label=label,side=side,roots=roots,source='320-8 / Index',status='compiled')
   try:model['cells']=m.compile_cells(sheets,roots=[('Index',c) for c in roots.values()])
   except Exception as e:model.update(status='Unsupported',reason=('Index!K3 uses comma union; freshly recalculated source returns #VALUE!. No scalar rewrite is authorized.' if model['id']=='1-9-head' else f'{type(e).__name__}: {e}'))
   models.append(model)
json.dump(models,open('wind-reader/v5/models.json','w'),ensure_ascii=False,separators=(',',':'))
print([(m['label'],m['side'],m['status'],m.get('reason')) for m in models])
