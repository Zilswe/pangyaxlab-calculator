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
fields = ['pbScreen', 'aimScreen', 'percent', 'caliper', 'spin', 'hwi']
home_profiles = [
    ('dunk280-s11', '2W Dunk 280y s11', 2, ('K','L')),
    ('dunk260-s11', '3W Dunk 260y s11', 2, ('O','P')),
    ('dunk318-s30', '1W Dunk 318y s30', 10, ('K','L')),
    ('dunk328-s30', '1W Dunk 328y s30', 10, ('O','P')),
    ('dunk280-s30', '2W Dunk 280y s30', 10, ('S','T')),
    ('dunk260-s30', '3W Dunk 260y s30', 10, ('W','X')),
    ('toma318-s7', '1W Tomahawk 318y s7', 18, ('G','H')),
    ('toma298-s7', '2W Tomahawk 298y s7', 18, ('K','L')),
    ('toma278-s7', '3W Tomahawk 278y s7', 18, ('O','P')),
    ('toma318-s30', '1W Tomahawk 318y s30', 18, ('W','X')),
    ('toma328-s30', '1W Tomahawk 328y s30', 18, ('AA','AB')),
    ('spike318-s7', '1W Spike 318y s7', 27, ('G','H')),
    ('spike328-s7', '1W Spike 328y s7', 27, ('K','L')),
    ('spike318-s30', '1W Spike 318y s30', 27, ('O','P')),
    ('spike328-s30', '1W Spike 328y s30', 27, ('S','T')),
]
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
        *((f'{name}-{side}', label, side, dict(zip(
            fields, [f'{column}{row + offset}' for offset in range(6)])))
          for name, label, row, columns in home_profiles
          for side, column in zip(('tail', 'head'), columns)),
    ]),
    (2, sys.argv[3], 'Home', [
        (f'{name}-{side}', label, side,
         dict(zip(['hwi','pbScreen','percent','caliper','spin','aimScreen'],
                  [f'{column}{row + offset}' for offset in range(6)])))
        for name, label, row, columns in [
            ('legacy-dunk-s11', '280 workbook Dunk s11', 2, ('H', 'I')),
            ('legacy-dunk-s30', '280 workbook Dunk s30', 10, ('H', 'I')),
            ('legacy-toma-1w', '280 workbook 1W Tomahawk s7', 18, ('H', 'I')),
            ('legacy-toma-2w', '280 workbook 2W Tomahawk s7', 18, ('J', 'K')),
            ('legacy-toma-3w', '280 workbook 3W Tomahawk s7', 18, ('L', 'M')),
            ('legacy-double-toma', '280 workbook 1W Double Tomahawk s7', 18, ('N', 'O')),
            ('legacy-spike', '280 workbook 1W Spike s7', 26, ('H', 'I')),
        ]
        for side, column in zip(('tail', 'head'), columns)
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
        if source == 2:
            model.update(rangeInput='A20', screenInput='B23', clubDistances=[266,276,280,286])
        try:
            model['cells'] = compiler.compile_cells(sheets, roots=[(sheet, cell) for cell in roots.values()])
        except (AssertionError, KeyError, ValueError) as error:
            model.update(status='Unsupported', reason=f'{type(error).__name__}: {error}')
        models.append(model)
        print(name, model['status'], model.get('reason', ''))
Path('wind-reader/v5/extra-models.json').write_text(json.dumps(models, ensure_ascii=False, separators=(',', ':')))
