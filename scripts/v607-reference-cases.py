"""Recalculate targeted copies of already-converted workbooks, not a full audit.

Requires openpyxl and LibreOffice. No original workbook is saved or overwritten.
Example: python3 scripts/v607-reference-cases.py --converted-dir /tmp/xlab-v5-converted
"""
import argparse
import json
import pathlib
import subprocess
import tempfile
import openpyxl

p = argparse.ArgumentParser()
p.add_argument('--converted-dir', required=True, type=pathlib.Path)
a = p.parse_args()
target = pathlib.Path(tempfile.mkdtemp(prefix='xlab-v607-reference-'))
inputs, outputs = target/'in', target/'out'
inputs.mkdir()
outputs.mkdir()
models = sum([json.loads(pathlib.Path(f'docs/wind-reader/v5/{n}.json').read_text())
              for n in ['models', 'extra-models']], [])
for book in ['320-8', '2-new300', '3-280']:
    for angle in [0, 60, 90]:
        w = openpyxl.load_workbook(a.converted_dir/(book+'.xlsx'))
        s = w['Index' if book == '320-8' else 'Home']
        for cell, value in {'B1':220,'B2':0,'B3':3,'B4':angle,'B5':0,'B6':1}.items():
            s[cell] = value
        s['B9' if book == '320-8' else 'B25' if book == '2-new300' else 'B23'] = 1
        if book == '3-280':
            s['A20'] = 280
        w.calculation.fullCalcOnLoad = True
        w.save(inputs/f'{book}-a{angle}.xlsx')
        w.close()
subprocess.run(['soffice', '-env:UserInstallation='+ (target/'lo-profile').as_uri(),
                '--headless', '--convert-to', 'xlsx', '--outdir', str(outputs),
                *map(str, sorted(inputs.glob('*.xlsx')))], check=True)
rows = []
for book in ['320-8', '2-new300', '3-280']:
    for angle in [0, 60, 90]:
        w = openpyxl.load_workbook(outputs/f'{book}-a{angle}.xlsx', data_only=True)
        sheet = 'Index' if book == '320-8' else 'Home'
        for m in models:
            if m['id'].startswith('6i') or not m['source'].startswith(book):
                continue
            rows.append({'model':m['id'],'workbook':book+'.xlsx','sheet':sheet,
                         'roots':m['roots'],
                         'input':{'distance':220,'height':0,'wind':3,'angle':angle,
                                  'slope':0,'lie':100,'screenMultiplier':1,
                                  **({'clubDistance':280} if m.get('rangeInput') else {})},
                         'expected':{k:w[sheet][c].value for k,c in m['roots'].items()}})
        w.close()
fixture = {'provenance':'LibreOffice recalculation of independent copies; not JS predictions or gameplay.',
           'rows':rows}
output = target/'recalculated-workbooks.json'
output.write_text(json.dumps(fixture,ensure_ascii=False,indent=2)+'\n')
print(output)
