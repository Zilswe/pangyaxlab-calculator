"""Capture Excel-formula results from the original Calc copy and two what-if copies.

Run after recalculating copies in LibreOffice. Supply the pristine recalculated
new300 case followed by copies where 1w s11!B23 alone was set to the nearest
phase-only power root for Spin 10 and Spin 11, respectively. The copies are
test probes; they do not provide supported shot settings.
"""
import json
import sys
from openpyxl import load_workbook

rows = []
for requested, path in zip((None, 10, 11), sys.argv[1:], strict=True):
    book = load_workbook(path, read_only=True, data_only=True)
    home, dunk = book['Home'], book['1w s11']
    fields = ['pbScreen', 'aimScreen', 'percent', 'caliper', 'spin', 'hwi']
    expected = dict(zip(fields, (home[f'G{i}'].value for i in range(2, 8)), strict=True))
    expected['hwiCoefficient'] = dunk['E37'].value
    rows.append({
        'requested': requested,
        'powerCell': dunk['B23'].value,
        'spinCell': dunk['B25'].value,
        'gain': (dunk['B12'].value-dunk['B19'].value)/(dunk['B12'].value-dunk['B20'].value),
        'expected': expected,
    })
print(json.dumps(rows, indent=2))
