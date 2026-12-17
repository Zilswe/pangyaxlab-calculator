"""Read results from workbook copies freshly recalculated by LibreOffice."""
import json
import sys
from pathlib import Path

import openpyxl

models = json.loads(Path('wind-reader/v5/extra-models.json').read_text())
cases = [
    ('6i', 130, -2, 3, 45, 158),
    ('6i', 142, -7, 6, 65, 158),
    ('double-toma', 226.18, -2.5, 1, 75.8, None),
    ('double-toma', 235, -12, 7, 54, None),
    ('6i', 110, -2, 3, 45, 158),
    ('6i', 118, -2, 3, 45, 158),
    ('6i', 75, -2, 3, 45, 158),
    ('6i', 80, -2, 3, 45, 160),
]
out = []
for index, (kind, distance, height, wind, angle, club_distance) in enumerate(cases):
    workbook = openpyxl.load_workbook(Path(sys.argv[1]) / f'case-{index}.xlsx', data_only=True)
    inputs = dict(distance=distance, height=height, wind=wind, angle=angle)
    if club_distance is not None:
        inputs.update(clubDistance=club_distance, spin=6)
    for model in models:
        if not model['id'].startswith(kind):
            continue
        sheet = workbook[model['sheet']]
        expected = {field: sheet[cell].value for field, cell in model['roots'].items()}
        out.append(dict(model=model['id'], input=inputs, expected=expected))
Path('wind-reader/v5/extra-references.json').write_text(json.dumps(out, indent=2) + '\n')
