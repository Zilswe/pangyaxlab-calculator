"""Export shot roots from 280 workbook copies recalculated by Calc."""
import json
import sys
from pathlib import Path

from openpyxl import load_workbook

profiles = [
    ('legacy-toma-1w', '1W', 'tomahawk', 1, 0, 'H', 'I', 18),
    ('legacy-toma-2w', '2W', 'tomahawk', 1, -20, 'J', 'K', 18),
    ('legacy-toma-3w', '3W', 'tomahawk', 1, -40, 'L', 'M', 18),
    ('legacy-double-toma', '1W', 'double-tomahawk', 2, 10, 'N', 'O', 18),
    ('legacy-spike', '1W', 'spike', 1, 0, 'H', 'I', 26),
]
fields = ('hwi', 'pbScreen', 'percent', 'caliper', 'spin', 'aimScreen')
rows = []
for filename in sys.argv[1:]:
    workbook = load_workbook(filename, data_only=True)
    home = workbook['Home']
    normal = home['A20'].value
    range_sheet = workbook[f'R{normal}']
    inputs = dict(zip(('distance','height','wind','angle','slope','lie'),
                      (home[f'B{i}'].value for i in range(1,7))))
    inputs['lie'] *= 100
    inputs['screenMultiplier'] = home['B23'].value
    for model, club, shot, ps, offset, tail, head, start in profiles:
        effective_range = range_sheet['F363'].value + offset
        for side, col in [('tail', tail), ('head', head)]:
            row = {
                'case': Path(filename).stem, 'model': f'{model}-{side}', 'side': side,
                'choice': dict(club=club, shot=shot, ps=ps, spin=7, distance=effective_range),
                'input': inputs,
                'expected': {key: home[f'{col}{start + i}'].value for i, key in enumerate(fields)},
            }
            rows.append(row)
print(json.dumps(rows, indent=2))
