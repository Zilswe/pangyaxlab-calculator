"""Compile the selected workbook cells into data-only expression trees."""
import argparse
import json
from pathlib import Path
from openpyxl import load_workbook
from openpyxl.formula import Tokenizer
from openpyxl.utils.cell import coordinate_to_tuple, get_column_letter

OUTPUTS = {
    'toma': [['E4','E5','E3','E6','E7','E8'], ['F4','F5','F3','F6','F7','F8']],
    'dunk': [['I4','I5','I3','I7','I8','I9','I6'], ['J4','J5','J3','J7','J8','J9','J6']],
}
PRECEDENCE = dict.fromkeys(['=', '<>', '<', '>', '<=', '>='], 1) | {
    '+': 2, '-': 2, '*': 3, '/': 3, '^': 4,
}

def compile_book(path, model):
    workbook = load_workbook(path, read_only=True)
    sheets = {sheet.title: {cell.coordinate: cell.value for row in sheet for cell in row
                            if cell.value is not None} for sheet in workbook}
    workbook.close()
    return compile_cells(sheets, model)

def compile_cells(sheets, model=None, roots=None):
    compiled = {}
    def reference(sheet, token):
        prefix, _, address = token.rpartition('!')
        sheet = prefix.strip("'") or sheet
        parts = address.replace('$', '').split(':')
        if len(parts) == 1:
            return ['ref', visit(sheet, parts[0])]
        corners = [coordinate_to_tuple(part) for part in parts]
        rows, columns = zip(*corners)
        return ['range', [[visit(sheet, f'{get_column_letter(col)}{row}')
                           for col in range(min(columns), max(columns) + 1)]
                          for row in range(min(rows), max(rows) + 1)]]

    def visit(sheet, address):
        key = f'{sheet}!{address}'
        if key in compiled:
            return key
        value = sheets[sheet].get(address)
        compiled[key] = ['value', value]
        if not isinstance(value, str) or not value.startswith('='):
            return key
        tokens = [token for token in Tokenizer(value).items if token.type != 'WHITE-SPACE']
        position = 0
        def take():
            nonlocal position
            token = tokens[position]
            position += 1
            return token
        def expr(minimum=0):
            token = take()
            if token.type == 'OPERATOR-PREFIX':
                node = ['unary', token.value, expr(5)]
            elif token.type == 'PAREN' and token.subtype == 'OPEN':
                node = expr()
                assert take().subtype == 'CLOSE'
            elif token.type == 'FUNC' and token.subtype == 'OPEN':
                args = []
                if tokens[position].subtype != 'CLOSE':
                    while True:
                        args.append(['value',0] if tokens[position].type == 'SEP' else expr())
                        if tokens[position].type != 'SEP':
                            break
                        take()
                assert take().subtype == 'CLOSE'
                node = ['call', token.value[:-1].upper(), args]
            elif token.subtype == 'RANGE':
                node = reference(sheet, token.value)
            elif token.subtype == 'NUMBER':
                node = ['value', float(token.value)]
            elif token.subtype == 'TEXT':
                node = ['value', token.value[1:-1].replace('""', '"')]
            elif token.subtype == 'LOGICAL':
                node = ['value', token.value == 'TRUE']
            else:
                raise ValueError(f'{key}: {token.value}')
            while position < len(tokens) and tokens[position].type == 'OPERATOR-INFIX':
                op = tokens[position].value
                level = PRECEDENCE[op]
                if level < minimum:
                    break
                take()
                node = ['binary', op, node, expr(level + 1)]
            return node
        compiled[key] = expr()
        assert position == len(tokens), (key, [(t.value,t.type,t.subtype) for t in tokens[position:position+5]])
        return key
    if roots is not None:
        for sheet, address in roots:
            visit(sheet, address)
        return compiled
    outputs = {
        '280-8': OUTPUTS,
        '280-8-woods': {
            'toma2': [['E13','E14','E12'], ['F13','F14','F12']],
            'dunk2': [['I13','I14','I12','I15'], ['J13','J14','J12','J15']],
            'toma3': [['E20','E21','E19'], ['F20','F21','F19']],
            'dunk3': [['I20','I21','I19','I22'], ['J20','J21','J19','J22']],
        },
        '286-6-3w': {'dunk3': [['I19','I20','I18','I21'], ['J19','J20','J18','J21']]},
        '302-8-3w': {'dunk3': [['I20','I21','I19','I22'], ['J20','J21','J19','J22']]},
        '286-6': {'dunk': [['I4','I5','I3','I6'], ['J4','J5','J3','J6']]},
        '302-8-dunk': {'dunk': [['I4','I5','I3','I6'], ['J4','J5','J3','J6']]},
        '302-8': {'toma': [['E4','E5','E3','E6'], ['F4','F5','F3','F6']]},
    }[model]
    for groups in outputs.values():
        for group in groups:
            for cell in group:
                visit('Calculadora', cell)
    if 'dunk' in outputs:
        for address in ['J13', 'J14']:
            visit('DUNK_1W', address)
    if 'toma' in outputs:
        for address in ['J11', 'J12']:
            visit('CC', address)
    return compiled

if __name__ == '__main__':
    cli = argparse.ArgumentParser()
    cli.add_argument('workbook', type=Path)
    cli.add_argument('output', type=Path)
    cli.add_argument('--model', choices=['286-6-3w', '302-8-3w', '280-8', '280-8-woods', '286-6', '302-8', '302-8-dunk'], default='280-8')
    args = cli.parse_args()
    args.output.write_text(json.dumps(compile_book(args.workbook, args.model), ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
