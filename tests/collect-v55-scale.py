"""Extract three source results from LibreOffice-recalculated workbook copies."""
import json
import sys
from openpyxl import load_workbook

settings = (
    ('dunk300-s11-tail', 'Home', 'B25', 'G2 G3 G4 G5 G6 G7', 300),
    ('1-5-tail', 'Index', 'B9', 'F2 F3 F4 F5 F6 F7', 320),
    ('legacy-dunk-s11-tail', 'Home', 'B23', 'H3 H7 H4 H5 H6 H2', 280),
)
rows = []
for (model,page,scale,outputs,range_y), filename in zip(settings,sys.argv[1:],strict=True):
    book = load_workbook(filename,read_only=True,data_only=True)
    source = book[page]
    names = ('distance','height','wind','angle','slope','lie')
    params = dict(zip(names,(source[f'B{i}'].value for i in range(1,7)),strict=True))
    params['lie'] *= 100
    params['screenMultiplier'] = source[scale].value
    fields = ('pbScreen','aimScreen','percent','caliper','spin','hwi')
    rows.append(dict(model=model,distance=range_y,input=params,
        expected=dict(zip(fields,(source[cell].value for cell in outputs.split()),strict=True))))
print(json.dumps(rows,indent=2))
