import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculate } from '../calculator.mjs';
import { excel } from '../excel.mjs';

const cells = JSON.parse(readFileSync(new URL('../280-8.json', import.meta.url)));
const cached = JSON.parse(readFileSync(new URL('./excel-cache.json', import.meta.url)));
const input = {
  distance: cached.B1, elevation: cached.B2, wind: cached.B3, angle: cached.B4,
  normal: 280, power: 298, card: 8,
};
const cases = [
  ['toma','power','VF','E',[4,5,3,6,7,8]],
  ['toma','power','VB','F',[4,5,3,6,7,8]],
  ['dunk','normal','VF','I',[4,5,3,7,8,9,6]],
  ['dunk','normal','VB','J',[4,5,3,7,8,9,6]],
];
for (const [shot, mode, windSide, col, rows] of cases) {
  test(shot + ' ' + windSide + ' reproduces Excel cached values', () => {
    const result = calculate(cells, { ...input, shot, mode, windSide });
    assert.equal(result.error, undefined);
    for (const [index, key] of ['percent','power','pb','left','right','aim','spin'].entries()) {
      if (rows[index]) assert.ok(Math.abs(result[key] - cached[col + rows[index]]) < 1e-9, key);
    }
  });
}
test('changes to the inputs recompute workbook cells', () => {
  const a = calculate(cells, { ...input, shot:'dunk', mode:'normal', windSide:'VF', wind:0 });
  const b = calculate(cells, { ...input, shot:'dunk', mode:'normal', windSide:'VF' });
  assert.equal(a.error, undefined);
  assert.notEqual(a.power, b.power);
  assert.equal(a.pb, 0);
});
test('unsupported club range, card, shot mode, distance and side are blocked', () => {
  const baseline = { ...input, shot:'toma', mode:'power', windSide:'VF' };
  for (const altered of [{normal:281,power:299}, {card:6}, {mode:'normal'}, {distance:10}, {windSide:''}]) {
    assert.ok(calculate(cells, { ...baseline, ...altered }).error);
  }
});
for (const [shot, mode] of [['dunk', 'normal'], ['toma', 'power']]) {
  test('Kooh 281/299 is blocked for ' + shot + ' in both wind directions', () => {
    for (const windSide of ['VF', 'VB']) {
      const answer = calculate(cells, { ...input, shot, mode, windSide, normal: 281, power: 299 });
      assert.deepEqual(answer, { error: 'ยังไม่มีสูตรที่ตรวจสอบแล้วสำหรับชุดระยะไม้และโบนัสนี้' });
    }
  });
}
test('Excel IF is lazy and approximate lookup handles an exact boundary', () => {
  const read = excel({
    A: ['call','IF',[['value', false],['ref','missing'],['value',4]]],
    B: ['call','VLOOKUP',[['value',4],['range',[['A','C'],['D','E']]],['value',2]]],
    C: ['value',7], D: ['value',8], E: ['value',9],
  }, {});
  assert.equal(read('A'), 4);
  assert.equal(read('B'), 7);
});

for (const [id, normal, power, card, shot, mode, columns] of [
  ['286-6',286,302,6,'dunk','normal','IJ'],
  ['302-8',302,320,8,'toma','power','EF'],
]) {
  const workbook = JSON.parse(readFileSync(new URL('../' + id + '.json', import.meta.url)));
  const data = JSON.parse(readFileSync(new URL('./' + id + '-cache.json', import.meta.url)));
  for (const [index, windSide] of ['VF','VB'].entries()) {
    test(id + ' ' + windSide + ' reproduces independent workbook outputs', () => {
      const answer = calculate(workbook, { distance:data.B1, elevation:data.B2, wind:data.B3,
        angle:data.B4, normal, power, card, shot, mode, windSide });
      assert.equal(answer.error, undefined);
      for (const [key, row] of Object.entries({ pb:3, percent:4, power:5, spin:6 })) {
        assert.ok(Math.abs(answer[key] - data[columns[index] + row]) < 1e-9, key);
      }
      assert.equal(answer.left, undefined);
    });
  }
}

const recalculated = JSON.parse(readFileSync(new URL('./recalculated-cases.json', import.meta.url)));
const formulaSets = Object.fromEntries(['280-8', '286-6', '302-8'].map(id => [
  id, JSON.parse(readFileSync(new URL('../' + id + '.json', import.meta.url))),
]));
for (const { model, input, expected } of recalculated) {
  test(`recalculated ${model} ${input.shot} ${input.distance}y ${input.windSide}`, () => {
    const answer = calculate(formulaSets[model], input);
    if (expected.pb === '#DIV/0!') {
      assert.deepEqual(answer, { error: 'สูตร Excel ให้ข้อผิดพลาดสำหรับข้อมูลชุดนี้' });
      return;
    }
    assert.equal(answer.error, undefined);
    for (const [key, value] of Object.entries(expected)) {
      assert.equal(typeof value, 'number', key);
      assert.ok(Math.abs(answer[key] - value) < 1e-9, key);
    }
  });
}
