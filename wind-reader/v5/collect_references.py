"""Collect freshly recalculated LibreOffice reference outputs, not upload caches."""
import json,sys
from pathlib import Path
import openpyxl
out=[]
inputs=[dict(distance=226.18,height=-2.5,wind=1,angle=75.8),dict(distance=197.8,height=-1.33,wind=4,angle=128.6),dict(distance=225.48,height=-79.53,wind=7,angle=45)]
for path in sorted(Path(sys.argv[1]).glob('case-*.xlsx')):
 i=int(path.stem.split('-')[1]);w=openpyxl.load_workbook(path,data_only=True)
 for club in ['1w','2w','3w']:
  sheet=f'{club} toma s7';roots=['B22','B23','B24','B25'] if inputs[i]['angle']<90 else ['B27','B28','B29','B30']
  out.append(dict(input=inputs[i],model=f'{club}-toma-s7',sheet=sheet,roots=roots,expected={key:w[sheet][cell].value for key,cell in zip(['sourceC','percent','caliper','spin'],roots)},reference='LibreOffice recalculated workbook copy'))
Path('wind-reader/v5/references.json').write_text(json.dumps(out,indent=2))
