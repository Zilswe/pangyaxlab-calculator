"""Read Calc-recalculated copies: new300, 320-8, 280. Never modifies them."""
import json
import sys
from openpyxl import load_workbook

inputs = ('distance', 'height', 'wind', 'angle', 'slope', 'lie')
fields = ('pbScreen', 'aimScreen', 'percent', 'caliper', 'spin', 'hwi')
cases = [
    (0, 'Home', 'B25', 'dunk300-s11-tail', 'G2 G3 G4 G5 G6 G7',
     '1w s11', 'E37', 300, 11),
    (0, 'Home', 'B25', 'dunk300-s30-tail', 'G10 G11 G12 G13 G14 G15',
     '1w s30', 'E37', 300, 30),
    (1, 'Index', 'B9', '1-5-tail', 'F2 F3 F4 F5 F6 F7',
     '1w s11', 'E33', 320, 11),
    (2, 'Home', 'B23', 'legacy-dunk-s11-tail', 'H3 H7 H4 H5 H6 H2',
     '280', 'O36', 280, 11),
    (2, 'Home', 'B23', 'legacy-dunk-s30-tail', 'H11 H15 H12 H13 H14 H10',
     '280', 'O165', 280, 30),
]
books = [load_workbook(filename, read_only=True, data_only=True) for filename in sys.argv[1:]]
rows = []
for index, page, scale, model, cells, internal, coefficient, distance, group in cases:
    sheet = books[index][page]
    params = {key: sheet[f'B{i}'].value for i, key in enumerate(inputs,1)}
    params['lie'] *= 100
    params['screenMultiplier'] = sheet[scale].value
    expected = dict(zip(fields, (sheet[cell].value for cell in cells.split())))
    expected['hwiCoefficient'] = books[index][internal][coefficient].value
    rows.append(dict(model=model,distance=distance,group=group,input=params,expected=expected))
print(json.dumps(rows, indent=2))
