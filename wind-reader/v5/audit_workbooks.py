"""Read-only inventory of supplied workbook copies; never treats cached values as formulas."""
import gzip, json, re, sys, zipfile
from collections import Counter
from pathlib import Path
import openpyxl

out = []
for name in sys.argv[1:]:
    path = Path(name)
    if not zipfile.is_zipfile(path):
        raise SystemExit(f'Expected converted OOXML copy: {path}')
    book = openpyxl.load_workbook(path, read_only=False, data_only=False, keep_links=True)
    sheets = []
    issues = []
    for sheet in book:
        formulas = []
        for row in sheet:
            for cell in row:
                if cell.data_type == 'f':
                    expr = cell.value
                    refs = re.findall(r"(?:'[^']+'|[\w.]+)!\$?[A-Z]+\$?\d+|\$?[A-Z]+\$?\d+", expr)
                    formulas.append({'cell':cell.coordinate,'formula':expr,'references':refs})
                    if re.search(r'#REF!|#VALUE!|#DIV/0!|\[[^]]+\]',expr):
                        issues.append({'sheet':sheet.title,'cell':cell.coordinate,'formula':expr})
                elif cell.data_type == 'e':
                    issues.append({'sheet':sheet.title,'cell':cell.coordinate,'error':cell.value})
        sheets.append({'name':sheet.title,'visibility':sheet.sheet_state,'rows':sheet.max_row,'columns':sheet.max_column,'formula_count':len(formulas),'formulas':formulas})
    out.append({'source':path.name,'sheets':sheets,'named_ranges':[str(k) for k in book.defined_names],'external_links':len(book._external_links),'issues':issues})
with gzip.open('wind-reader/v5/workbook-source-map.json.gz', 'wt', encoding='utf-8') as target:
    json.dump(out, target, ensure_ascii=False, separators=(',', ':'))
for book in out:
    print(book['source'],len(book['sheets']),sum(s['formula_count'] for s in book['sheets']),'formulas',len(book['issues']),'issues')
