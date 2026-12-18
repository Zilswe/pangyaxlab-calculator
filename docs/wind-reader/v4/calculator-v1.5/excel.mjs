const binary = {
  '+': (a, b) => Number(a) + Number(b), '-': (a, b) => a - b,
  '*': (a, b) => a * b, '/': (a, b) => a / b, '^': Math.pow,
  '=': (a, b) => a === b, '<>': (a, b) => a !== b,
  '<': (a, b) => a < b, '>': (a, b) => a > b,
  '<=': (a, b) => a <= b, '>=': (a, b) => a >= b,
};

function lookup(value, rows, column) {
  let match;
  for (const row of rows) {
    if (row[0] <= value) match = row;
    else break;
  }
  if (!match || column <= 0 || column > match.length) throw new RangeError('LOOKUP');
  return match[column - 1];
}

function round(value, digits, operation) {
  const scale = 10 ** digits;
  return (Math.sign(value) * operation(Math.abs(value) * scale)) / scale;
}

const functions = {
  RADIANS: value => value * Math.PI / 180,
  SIN: Math.sin, COS: Math.cos, POWER: Math.pow, ABS: Math.abs,
  MOD: (value, divisor) => value - divisor * Math.floor(value / divisor),
  ROUND: (value, digits) => round(value, digits, Math.round),
  ROUNDUP: (value, digits) => round(value, digits, Math.ceil),
  ROUNDDOWN: (value, digits) => round(value, digits, Math.floor),
  AND: (...values) => values.every(Boolean),
  INDEX: (rows, row, column) => {
    if (row < 1 || column < 1 || row > rows.length || column > rows[row - 1].length) throw new RangeError('INDEX');
    return rows[row - 1][column - 1];
  },
  LOOKUP: (value, rows) => lookup(value, rows, rows[0].length),
  VLOOKUP: (value, rows, column) => lookup(value, rows, column),
};

export function excel(cells, inputs, extraFunctions = {}) {
  const cache = new Map(Object.entries(inputs));
  function read(cell) {
    if (cache.has(cell)) return cache.get(cell);
    if (!Object.hasOwn(cells, cell)) throw new Error('Missing cell ' + cell);
    const result = evaluate(cells[cell]);
    if (typeof result === 'number' && !Number.isFinite(result)) throw new Error('Invalid result ' + cell);
    cache.set(cell, result);
    return result;
  }
  function evaluate([type, first, second, third]) {
    switch (type) {
      case 'value': return first ?? 0;
      case 'ref': return read(first);
      case 'range': return first.map(row => row.map(read));
      case 'unary': return first === '-' ? -evaluate(second) : +evaluate(second);
      case 'binary': return binary[first](evaluate(second), evaluate(third));
      case 'call':
        if (first === 'IF') return evaluate(second[0]) ? evaluate(second[1]) : second[2] ? evaluate(second[2]) : false;
        if (Object.hasOwn(extraFunctions, first)) return extraFunctions[first](...second.map(evaluate));
        if (!Object.hasOwn(functions, first)) throw new Error('Unsupported function ' + first);
        return functions[first](...second.map(evaluate));
      default: throw new Error('Unsupported expression');
    }
  }
  return read;
}
