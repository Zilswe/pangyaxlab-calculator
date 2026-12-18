"""Prepare an independent spreadsheet check from recalculated source cells.

Run with a directory containing 320-base, 320-positive, 300-positive and
iron-150 XLSX copies. Recalculate the generated spreadsheet in LibreOffice,
then pass the output XLSX as the optional third argument to export the JSON.
"""
import json
import sys
from pathlib import Path

from openpyxl import Workbook, load_workbook

root = Path(__file__).parent
source = Path(sys.argv[1])
sheet_refs = []

def capture(name, tab, model, club, roots):
    sheet = load_workbook(source / (name + '.xlsx'), data_only=True)[tab]
    inputs = dict(distance=sheet['B1'].value, height=sheet['B2'].value, wind=sheet['B3'].value,
                  angle=sheet['B4'].value, slope=sheet['B5'].value, lie=sheet['B6'].value*100,
                  screenMultiplier=1)
    values = {key: sheet[cell].value for key, cell in roots.items()}
    sheet_refs.append(dict(model=model, club=club, input=inputs, expected=values))

keys = ['pbScreen','aimScreen','percent','caliper','spin','hwi']
for name, tab, dist, base_id, cols in [
    ('320-base','Index',320,'1-5','FG'),
    ('320-positive','Index',320,'1-5','FG'),
    ('300-positive','Home',300,'dunk300-s11','GH'),
]:
    for side, col in zip(('tail','head'), cols):
        capture(name,tab,base_id+'-'+side,dist,dict(zip(keys,[f'{col}{r}' for r in range(2,8)])))
for side,col in zip(('tail','head'),'AB'):
    capture('iron-150','Index','6i-'+side,150,
            dict(zip(['pbScreen','percent','caliper','spin'],[f'{col}{r}' for r in range(12,16)])))

for name, tab, dist, base_id, cols in [
    ('320-height20','Index',320,'1-5','FG'),
    ('300-height20','Home',300,'dunk300-s11','GH'),
]:
    for side, col in zip(('tail','head'), cols):
        capture(name,tab,base_id+'-'+side,dist,dict(zip(keys,[f'{col}{r}' for r in range(2,8)])))

low = next(row for row in json.loads((root/'dunk300-references.json').read_text())
           if row['model']=='dunk300-s11-tail')['expected']
high = sheet_refs[0]['expected']
if len(sys.argv)==3:
    out=Workbook()
    tab=out.active
    tab.append(['low','high','target','flag','spin group','low power','high power','low spin',
                'high spin','low PB','high PB','low HWI','high HWI','position','power',
                'caliper','spin','PB','Aim','raw HWI'])
    for row,target in enumerate([291,310,358],2):
        tab.append([300,320,target,224.42,11,low['percent'],high['percent'],low['spin'],high['spin'],
                    low['pbScreen'],high['pbScreen'],low['hwi'],high['hwi'],
                    f'=(C{row}-A{row})/(B{row}-A{row})',
                    f'=F{row}+(G{row}-F{row})*N{row}',
                    f'=(360-ROUNDDOWN((1-O{row}/100)*360,0))*C{row}/360',
                    f'=E{row}-MOD(-360*O{row}/100,1)*((1-N{row})*(E{row}-H{row})/MOD(-360*F{row}/100,1)+N{row}*(E{row}-I{row})/MOD(-360*G{row}/100,1))',
                    f'=J{row}+(K{row}-J{row})*N{row}',f'=R{row}/(D{row}/186)*0.1',
                    f'=L{row}*45+(M{row}-L{row}*45)*N{row}'])
    out.save(sys.argv[2])
else:
    tab=load_workbook(sys.argv[3],data_only=True).active
    fit=[dict(club=tab[f'C{r}'].value,expected=dict(zip(
         ['percent','caliper','spin','pbScreen','aimScreen','hwi'],
         [tab[f'{c}{r}'].value for c in 'OPQRST']))) for r in range(2,5)]
    (root/'parametric-references.json').write_text(json.dumps(dict(source=sheet_refs,fit=fit),indent=2)+'\n')
