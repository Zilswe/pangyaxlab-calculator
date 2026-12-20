"""Generate Calc reference copies using existing Formula Map dependencies."""
import json
import sys
from pathlib import Path

from openpyxl import Workbook, load_workbook
from openpyxl.utils.cell import coordinate_to_tuple

folder = Path(__file__).resolve().parent.parent / 'docs/wind-reader/v5'
models = [model for filename in ('models.json','extra-models.json')
          for model in json.loads((folder / filename).read_text())
          if model['status'] == 'compiled']
cases = {
    'bottom': (224.42, -80, 4, 80.9, 0, 1),
    'level': (224.42, 0, 4, 80.9, 0, 1),
    'top': (224.42, 20, 4, 80.9, 0, 1),
    '3w-uphill': (216.43, 3.1, 5, 45.8, 0, .98),
    'spike-uphill': (305, 3.1, 3, 51, 0, 1),
    'iron-uphill': (75, 3.1, 2, 80.9, 0, 1),
}
sources = {
    '280': ('3-280.xlsx', 'Home', 'B23', {'A20':280}),
    '300': ('2-new300.xlsx', 'Home', 'B25', {}),
    '320': ('320-8.xlsx', 'Index', 'B9', {'B7':45,'B11':150}),
}
def group(name):
    return [m for m in models if m['source'].startswith({'280':'3-280','300':'2-new300','320':'320-8'}[name])]
def inputs(data):
    return dict(zip(('distance','height','wind','angle','slope','lie'),
                    (*data[:5],data[5]*100),strict=True))
def copy_dependencies(book, subset):
    cells = {ref for model in subset for ref in model['cells']}
    reduced = Workbook()
    reduced.remove(reduced.active)
    for sheet in book:
        refs = [ref.rsplit('!',1)[1] for ref in cells if ref.rsplit('!',1)[0]==sheet.title]
        if not refs:
            continue
        target = reduced.create_sheet(sheet.title)
        for address in refs:
            value = sheet[address].value
            if value is not None:
                target[address] = value
    return reduced

mode, output = sys.argv[1:3]
if mode == 'prepare':
    folder = Path(sys.argv[3])
    for name,(filename,page,scale,extra) in sources.items():
        original = load_workbook(folder / filename)
        reduced = copy_dependencies(original,group(name))
        sheet = reduced[page]
        sheet[scale] = 1
        for cell,value in extra.items():
            sheet[cell] = value
        for case,data in cases.items():
            if case=='iron-uphill' and name!='320':
                continue
            for i,value in enumerate(data,1):
                sheet[f'B{i}'] = value
            reduced.save(Path(output) / f'{name}-{case}.xlsx')
elif mode == 'collect':
    fixtures = []
    for name,(_,page,scale,extra) in sources.items():
        for case,data in cases.items():
            path = Path(output) / f'{name}-{case}.xlsx'
            if not path.exists():
                continue
            out = load_workbook(path,read_only=True,data_only=True)[page]
            subset = [m for m in group(name) if case!='iron-uphill' or m['id'].startswith('6i-')]
            addresses = {cell for m in subset for cell in m['roots'].values()}
            addresses.update([scale,'A20','B11',*(f'B{i}' for i in range(1,7))])
            max_row,max_col = map(max,zip(*(coordinate_to_tuple(cell) for cell in addresses)))
            cells = {cell.coordinate:cell.value for row in out.iter_rows(max_row=max_row,max_col=max_col)
                     for cell in row if hasattr(cell,'coordinate') and cell.coordinate in addresses}
            workbook_inputs = inputs(tuple(cells[f'B{i}'] for i in range(1,7)))
            rows = []
            for model in subset:
                expected = {key:cells.get(cell) for key,cell in model['roots'].items()}
                params = workbook_inputs | {'screenMultiplier':cells[scale]}
                if name=='280':
                    params['clubDistance'] = cells['A20']
                if model['id'].startswith('6i-'):
                    params['clubDistance'] = cells['B11']
                rows.append({'model':model['id'],'input':params,'expected':expected})
            fixtures.append({'workbook':name,'case':case,'rows':rows})
    print(json.dumps(fixtures,separators=(',',':')))
else:
    raise SystemExit('Use prepare or collect')
