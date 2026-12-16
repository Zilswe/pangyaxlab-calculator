"""Recalculate original audited expressions in isolated, macro-free sheets using Calc."""
import gzip
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import openpyxl

root = Path(sys.argv[1])
books = json.loads((root / 'inventory.json').read_text())['originals']
def sheets(prefix, names):
    book = next(b for b in books if b['file'].startswith(prefix))
    return {s: json.load(gzip.open(root / (book['sha256'][:12] + '-' +
        str(list(book['sheets']).index(s)) + '.json.gz')))['cells'] for s in names}

classic = sheets('302_8 - My', ['Calculadora', 'CC', 'Caliper'])
renewal = sheets('Excel 302_8', ['My_ChoppeR', 'Tomahawk'])
keys = set(json.loads(Path('wind-reader/v4/calculator-v1.5/302-8.json').read_text()))
keys.update(['Calculadora!E2', 'Calculadora!B15'])
blocks = json.loads((root / 'blocks.json').read_text())
models = json.loads(Path('wind-reader/v4/physics.json').read_text())['models']
for m,b in zip(models,blocks,strict=True):
    if m['base']==302 and m['card']==8 and m['shot']=='toma' and m['club']=='1W':
        keys.update(b['cells'])
sources = {**classic, **renewal}
book = openpyxl.Workbook()
book.remove(book.active)
distances = [226.17,226.18,226.19,255.28,255.29,257,258,258.42,258.43,260,280,322.2,322.21]
for i,d in enumerate(distances):
    for s in sources:
        book.create_sheet(f'case{i}_{s}')
    for key in sorted(keys):
        s,a = key.split('!')
        v = sources[s].get(a)
        if isinstance(v,str) and v.startswith('='):
            for sheet in sources:
                v = v.replace(sheet+'!',f'case{i}_{sheet}!')
        book[f'case{i}_{s}'][a] = v
    for s,inputs in [('Calculadora',[d,-2.5,1,75.8,0,0,1]),('My_ChoppeR',[d,-2.5,1,75.8,0,1])]:
        for j,v in enumerate(inputs,1):
            book[f'case{i}_{s}'][f'B{j}'] = v
with tempfile.TemporaryDirectory() as tmp:
    path = Path(tmp)
    book.save(path/'cases.xlsx')
    subprocess.run(['soffice','-env:UserInstallation='+(path/'profile').as_uri(),
        '--headless','--convert-to','xlsx','--outdir',str(path/'out'),str(path/'cases.xlsx')],check=True)
    result = openpyxl.load_workbook(path/'out/cases.xlsx',data_only=True)
    addresses = {'CC':['J11'],'Calculadora':['E2','E3','E4','E5','E6'],
                 'Tomahawk':['H17','H18','H19','H20','H128','H129','H130','H131']}
    rows = [dict(distance=d, **{s:{a:result[f'case{i}_{s}'][a].value for a in cells}
                                for s,cells in addresses.items()}) for i,d in enumerate(distances)]
    Path('research/tomahawk-302.json').write_text(json.dumps(rows,indent=2)+'\n')
