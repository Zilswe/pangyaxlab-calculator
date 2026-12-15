"""Replay a stratified sample of original Excel formula closures in LibreOffice."""
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile

import openpyxl

blocks = json.loads((Path(sys.argv[1]) / 'blocks.json').read_text())
models = json.loads(Path('wind-reader/v4/physics.json').read_text())['models']
workbook = openpyxl.Workbook()
workbook.remove(workbook.active)
cases = []
for block in blocks:
    i = block['model']
    model = models[i]
    iron = model['club'] == '6I'
    for strong in (False, True):
        normal = model['base'] or (140 + 2*(i % 9) if iron else 230 + i % 47)
        gauge = normal + ((model['card'] or 0) + 10 if model['shot'] in ('toma', 'spike', 'dunkPower') else 0)
        dial = 5*((i*17 + (180//5 if strong else 0)) % 73)
        half = dial % 180
        angle = min(half,180-half)
        params = dict(normal=normal, distance=round(gauge*(.83+.03*(i%5)),2) if not iron else 5+i%56,
                      elevation=((i*11+int(strong)*13)%31)-15, wind=(6+i%4 if strong else i%6),
                      angle=angle, terrain=1, slope=0)
        sheets = {cell.split('!')[0] for cell in block['cells']}
        prefix = f'c{len(cases)}_'
        aliases = {sheet:prefix+str(j) for j,sheet in enumerate(sorted(sheets))}
        for alias in aliases.values():
            workbook.create_sheet(alias)
        for key,value in block['cells'].items():
            sheet,cell = key.split('!')
            if key in block['inputs']:
                value = params[block['inputs'][key]]
            elif isinstance(value,str) and value.startswith('='):
                for ref in sheets:
                    value = re.sub(r"(?<![\w'])(?:'"+re.escape(ref)+r"'|"+re.escape(ref)+r')!',aliases[ref]+'!',value)
            if value is not None:
                workbook[aliases[sheet]][cell] = value
        n = 3 if iron else 4
        offset = n if 90 < dial < 270 else 0
        roots = [(aliases[s],a) for s,a in block['roots'][offset:offset+n]]
        cases.append((i,dial,params,roots))

with tempfile.TemporaryDirectory() as directory:
    root = Path(directory)
    workbook.save(root/'matrix.xlsx')
    subprocess.run(['soffice','-env:UserInstallation='+(root/'profile').as_uri(),'--headless',
                    '--convert-to','xlsx','--outdir',str(root/'out'),str(root/'matrix.xlsx')],check=True)
    result = openpyxl.load_workbook(root/'out/matrix.xlsx',data_only=True)
    rows = [[i,dial,inputs,[result[s][a].value for s,a in roots]] for i,dial,inputs,roots in cases]
Path('research/wind-matrix-reference.json').write_text(json.dumps(rows,separators=(',',':'))+'\n')
