"""Compile mapped roots for 6I, Double Tomahawk and 300y Dunk from the existing map."""
import gzip
import importlib.util
import json
import sys
from pathlib import Path

import openpyxl

spec = importlib.util.spec_from_file_location('extract', 'manual-v1/tools/extract.py')
compiler = importlib.util.module_from_spec(spec)
spec.loader.exec_module(compiler)
inventory = json.load(gzip.open('wind-reader/v5/workbook-source-map.json.gz', 'rt'))
models = []
for source, workbook_path, sheet, configurations in [
    (0, sys.argv[1], 'Index', [
        ('6i-tail', '6I', 'tail', dict(pbScreen='A12', percent='A13', caliper='A14', spin='A15')),
        ('6i-head', '6I', 'head', dict(pbScreen='B12', percent='B13', caliper='B14', spin='B15')),
    ]),
    (1, sys.argv[2], 'Home', [
        ('double-toma-tail', '1W Double Tomahawk s7', 'tail', dict(zip(
            ['pbScreen', 'aimScreen', 'percent', 'caliper', 'spin', 'hwi'],
            ['S18', 'S19', 'S20', 'S21', 'S22', 'S23']))),
        ('double-toma-head', '1W Double Tomahawk s7', 'head', dict(zip(
            ['pbScreen', 'aimScreen', 'percent', 'caliper', 'spin'],
            ['T18', 'T19', 'T20', 'T21', 'T22']))),
        *((f'dunk300-s{group}-{side}', f'1W Dunk 300y s{group}', side,
           dict(zip(['pbScreen', 'aimScreen', 'percent', 'caliper', 'spin', 'hwi'],
                    [f'{column}{row + offset}' for offset in range(6)])))
          for group, row in [(11, 2), (30, 10)]
          for side, column in [('tail', 'G'), ('head', 'H')]),
    ]),
]:
    workbook = openpyxl.load_workbook(workbook_path)
    sheets = {s.title: {c.coordinate: c.value for row in s for c in row
                        if c.value is not None and c.data_type != 'f'} for s in workbook}
    for entry in inventory[source]['sheets']:
        sheets[entry['name']].update({f['cell']: f['formula'] for f in entry['formulas']})
    for name, label, side, roots in configurations:
        model = dict(id=name, label=label, side=side, sheet=sheet, roots=roots,
                     source=f"{inventory[source]['source']} / {sheet}", status='compiled')
        try:
            model['cells'] = compiler.compile_cells(sheets, roots=[(sheet, cell) for cell in roots.values()])
        except (AssertionError, KeyError, ValueError) as error:
            model.update(status='Unsupported', reason=f'{type(error).__name__}: {error}')
        models.append(model)
        print(name, model['status'], model.get('reason', ''))
Path('wind-reader/v5/extra-models.json').write_text(json.dumps(models, ensure_ascii=False, separators=(',', ':')))
