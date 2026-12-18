"""Read independent results from freshly recalculated workbook copies.

Case files for new300 vary Home!B5, B6, B25. The PX copies set B5 = D13
and fill B11:B19 and D11. For 280 the filename is the value of Home!A20.
"""
import json
import sys
from pathlib import Path

from openpyxl import load_workbook

root = Path(__file__).parent
models = json.loads((root / 'extra-models.json').read_text())
home_models = [m for m in models if m['sheet'] == 'Home' and not m.get('rangeInput')]
legacy_models = [m for m in models if m.get('rangeInput')]
out = []

def capture(path, name, selected, extra=None, pixels=False):
    sheet = load_workbook(path, data_only=True, read_only=False)['Home']
    inputs = dict(distance=sheet['B1'].value, height=sheet['B2'].value,
                  wind=sheet['B3'].value, angle=sheet['B4'].value,
                  slope=sheet['B5'].value, lie=sheet['B6'].value * 100,
                  screenMultiplier=sheet['B23' if extra else 'B25'].value)
    if extra:
        inputs.update(extra)
    refs = {m['id']: {k: sheet[c].value for k, c in m['roots'].items()} for m in selected}
    row = dict(name=name, input=inputs, expected=refs)
    if pixels:
        row['pixels'] = dict(values=[sheet[f'B{r}'].value for r in range(11,20)],
                             direction=sheet['D11'].value)
    out.append(row)

for path in sorted(Path(sys.argv[1]).glob('case-*.xlsx')):
    capture(path, path.stem, home_models)
for path in sorted(Path(sys.argv[2]).glob('px-*.xlsx')):
    capture(path, path.stem, home_models, pixels=True)
for path in sorted(Path(sys.argv[3]).glob('*.xlsx')):
    capture(path, '280-' + path.stem, legacy_models, dict(clubDistance=int(path.stem)))

(root / 'engine-references.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n')
