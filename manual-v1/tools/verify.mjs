import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculate, calculateWorkbook, workbookFor } from '../calculator.mjs';
import { excel } from '../excel.mjs';
import { dialDirection, directionForAngle, pointAngle, windFromDirection } from '../geometry.mjs';
import { createInputHistory } from '../history-store.mjs';
import { formatPB4 } from '../result-format.mjs';
import { clubReferences, createClubProfiles, currentOneWood, powerShotRange, shotMode, totalToPowerBonus } from '../club-profiles.mjs';
import { estimateAim } from '../estimated-aim.mjs';
import { backtestProfiles, runStudy } from './profile-backtest.mjs';
import { calibrationReferences, closestAim, compareCalibration, reportedShots, sweepShotTwo } from '../calibration-study.mjs';

test('calibration report reference outputs agree with Calc for both shots', () => {
  const rows = JSON.parse(readFileSync(new URL('./calibration-calc.json', import.meta.url)));
  assert.equal(rows.length, 18);
  for (const ref of calibrationReferences) {
    const c = JSON.parse(readFileSync(new URL(`../${ref.workbook}.json`, import.meta.url)));
    for (const row of rows.filter(row => row.normal === ref.normal)) {
      const shot = reportedShots[row.shotIndex];
      const { model, delta } = compareCalibration(c, ref, shot, row.angle);
      for (const [metric, expected] of Object.entries(row.expected)) {
        assert.ok(Math.abs(model[metric] - expected) < 1e-9, `${ref.name} ${row.angle} ${metric}`);
      }
      assert.equal(delta.caliper, model.caliper - shot.actual.caliper);
      assert.equal(delta.aimDegrees, model.aimDegrees - shot.actual.aimDegrees);
      assert.equal(delta.lateralYards, model.lateralYards - shot.actual.lateralYards);
    }
  }
});

test('every VF sweep point is covered and constant Caliper cannot identify the angle', () => {
  for (const [index, ref] of calibrationReferences.entries()) {
    const c = JSON.parse(readFileSync(new URL(`../${ref.workbook}.json`, import.meta.url)));
    const rows = sweepShotTwo(c, ref);
    assert.deepEqual(rows.map(row => row.angle), Array.from({ length: 151 }, (_, i) => (150 + i) / 10));
    assert.equal(new Set(rows.map(row => row.model.caliper)).size, 1);
    assert.equal(closestAim(rows, 0.35).angle, [16.4, 17.1][index]);
    assert.equal(closestAim(rows, 0.49).angle, [23.3, 24.3][index]);
    if (index === 0) assert.equal(closestAim(rows, 0.49, 'excelAim').angle, 23.2);
  }
});

test('profile backtesting excludes the held profile, endpoints and invalid workbook results', () => {
  const rows = [[280, 10], [286, 12], [290, 20]].map(([normal, pb]) => ({
    family: 'legacy', shot: 'dunk', side: 'VF', normal, inputs: [230.83, -3.1, 4, 34.4],
    result: { pb, pb4: pb / 4, percent: 94, caliper: 260, spin: 11 },
  }));
  const [first, interior, last] = backtestProfiles(rows, 'normal');
  assert.equal(first.compared, 0);
  assert.equal(last.compared, 0);
  assert.equal(interior.compared, 1);
  assert.deepEqual(interior.summary.pb, { mae: 4, max: 4 });
  const broken = { ...rows[2], result: { ...rows[2].result, caliper: '#VALUE!' } };
  assert.equal(backtestProfiles([rows[0], rows[1], broken], 'normal')[1].compared, 0);
});

test('independently recalculated fixtures preserve coverage and reproduce numeric holdout errors', () => {
  const rows = JSON.parse(readFileSync(new URL('./profile-backtest-calc.json', import.meta.url)));
  assert.equal(rows.length, 208);
  const study = runStudy(rows);
  const dunk = study['legacy Dunk'].find(fold => fold.range === 286);
  const toma = study['legacy Tomahawk CC'].find(fold => fold.range === 302);
  assert.equal(dunk.compared, 8);
  assert.equal(toma.compared, 8);
  assert.equal(dunk.spinMatched, 4);
  assert.equal(dunk.spinCompared, 6);
  assert.ok(Math.abs(dunk.summary.percent.max - 0.1161) < 0.00005);
  assert.ok(Math.abs(toma.summary.caliper.max - 0.6389) < 0.00005);
  assert.equal(study['legacy Tomahawk same +8y (includes different formula at 356y)'][1].compared, 0);
});

test('backtest workbook rows agree with the app for existing 1W profiles', () => {
  const rows = JSON.parse(readFileSync(new URL('./profile-backtest-calc.json', import.meta.url)));
  const books = Object.fromEntries(['280-8', '286-6', '302-8'].map(id => [id,
    JSON.parse(readFileSync(new URL(`../${id}.json`, import.meta.url)))]));
  let compared = 0;
  for (const row of rows.filter(row => row.family === 'legacy')) {
    const { normal, power, card, shot, side, inputs: [distance, elevation, wind, angle] } = row;
    const input = { club: '1W', mode: shotMode(shot), normal, power, card, shot, windSide: side,
      distance, elevation, wind, angle };
    const id = workbookFor(input);
    if (!id) continue;
    const answer = calculate(books[id], input);
    assert.equal(answer.error, undefined);
    assert.ok(Math.abs(answer.percent - row.result.percent) < 1e-9);
    assert.ok(Math.abs(answer.power - row.result.caliper) < 1e-9);
    assert.ok(Math.abs(answer.pb - row.result.pb) < 1e-9);
    compared++;
  }
  assert.equal(compared, 32);
});

test('1W 302/320 Tomahawk tables cannot be selected for a Dunk shot', () => {
  const input = { club: '1W', normal: 302, power: 320, card: 8 };
  assert.equal(workbookFor({ ...input, shot: 'dunk', mode: 'normal' }), null);
  assert.equal(workbookFor({ ...input, shot: 'toma', mode: 'power' }), '302-8');
});

test('285y Hole-in-One confirms wind fold and geometry without supplying shot power', () => {
  const wind = windFromDirection(145.6);
  assert.equal(wind.angle, 34.4);
  assert.equal(wind.windSide, 'VB');
  assert.equal((Math.atan2(2.7, 230.83) * 180 / Math.PI).toFixed(3), '0.670');
  const input = { ...currentOneWood, club: '1W', shot: 'dunk', mode: 'normal',
    distance: 230.83, elevation: -3.1, wind: 4, angle: wind.angle, windSide: wind.windSide };
  const sheet = JSON.parse(readFileSync(new URL('../280-8.json', import.meta.url)));
  const reference = calculate(sheet, { ...input, ...clubReferences['1W'] });
  assert.equal(reference.percent.toFixed(2), '94.44');
  assert.equal(workbookFor(input), null);
  assert.equal(calculate(sheet, input).percent, undefined);
});

test('PB/4 divides the raw PB and rounds the quotient to two decimals', () => {
  assert.equal(formatPB4(8), '2.00');
  assert.equal(formatPB4(2.5799), '0.64');
  assert.equal(formatPB4(2.58), '0.65');
  assert.equal(formatPB4(-2.58), '-0.65');
});

test('input history persists numbers by field and orders usage and recency independently', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  const history = createInputHistory(storage, () => 1000);
  history.record('elevation', '-2.2');
  history.record('elevation', '-2.20');
  history.record('elevation', '0.5');
  history.record('distance', '-2.20');
  const restored = createInputHistory(storage);
  const { frequent, recent } = restored.lists('elevation');
  assert.deepEqual(frequent.map(entry => [entry.value, entry.count]), [['-2.20', 2], ['0.5', 1]]);
  assert.deepEqual(recent.map(entry => entry.value), ['0.5', '-2.20']);
  assert.ok(recent[0].lastUsed > recent[1].lastUsed);
  assert.deepEqual(restored.lists('elevation', '-2.').recent.map(entry => entry.value), ['-2.20']);
  restored.remove('elevation', '-2.2');
  assert.deepEqual(history.lists('elevation').recent.map(entry => entry.value), ['0.5']);
  assert.equal(history.lists('distance').recent[0].value, '-2.20');
});

test('input history ignores invalid drafts and remains usable when localStorage writes fail', () => {
  const history = createInputHistory({ getItem: () => null, setItem: () => { throw new Error('quota'); } });
  for (const value of ['', '-', 'Infinity', 'abc']) history.record('wind', value);
  assert.equal(history.lists('wind').recent.length, 0);
  history.record('wind', '4');
  history.record('wind', '4');
  assert.equal(history.lists('wind').frequent[0].count, 2);
  history.remove('wind', '4');
  assert.equal(history.lists('wind').recent.length, 0);
});

test('wind dial preserves its clockwise coordinates and selects the Excel column', () => {
  for (const [x, y, direction, angle, windSide, crosswind] of [
    [0, -1, 0, 0, 'VF', false], [1, 0, 90, 90, 'VF', true],
    [0, 1, 180, 0, 'VB', false], [-1, 0, 270, 90, 'VF', true],
  ]) {
    assert.equal(pointAngle(x, y), direction);
    assert.deepEqual(windFromDirection(direction), { angle, windSide, crosswind });
  }
  for (const [direction, expected] of [[89.9, 'VF'], [90.1, 'VB'], [269.9, 'VB'], [270.1, 'VF']]) {
    assert.deepEqual(windFromDirection(direction), { angle: 89.9, windSide: expected, crosswind: false });
  }
});

test('typed 15.9° maps back to the last dial quadrant without changing the Excel angle', () => {
  for (const [quadrant, expected] of [15.9, 164.1, 195.9, 344.1].entries()) {
    assert.equal(directionForAngle(quadrant, 15.9), expected);
    assert.equal(windFromDirection(expected).angle, 15.9);
  }
  assert.equal(dialDirection(359.96), 0);
});

const cells = JSON.parse(readFileSync(new URL('../280-8.json', import.meta.url)));
test('calibration #001 uses the raw workbook PB and shows the reported reference direction', () => {
  const input = { ...clubReferences['1W'], club: '1W', shot: 'dunk', mode: 'normal',
    distance: 227.73, elevation: -3.65, wind: 4, angle: 64.9, windSide: 'VB' };
  const answer = calculate(cells, input);
  assert.equal(answer.error, undefined);
  assert.ok(Math.abs(answer.pb / 4 - 3.45417464782654) < 1e-9); // LibreOffice output for Calculadora!J2
  assert.equal(answer.percent.toFixed(2), '92.82');
  const aim = estimateAim(answer.pb, input);
  assert.equal(aim.side, 'left');
  assert.equal(aim.calibrationMatch, true);
  assert.ok(aim.lateralYards > 4.6); // Using displayed PB/4 would give exactly 4.6.
  assert.equal(aim.lateralYards.toFixed(1), '4.6');
  assert.equal(aim.aimDegrees.toFixed(2), '1.16');
  assert.equal(estimateAim(answer.pb, { ...input, aimSide: 'right' }).side, 'right');
});

test('estimation does not infer a direction from VF/VB or the sign of PB', () => {
  for (const windSide of ['VF', 'VB']) {
    const input = { distance: 245, windSide };
    const aim = estimateAim(-13.8, input);
    assert.equal(aim.side, null);
    assert.equal(aim.lateralYards, estimateAim(13.8, input).lateralYards);
    assert.equal(estimateAim(-13.8, { ...input, aimSide: 'left' }).side, 'left');
  }
  assert.equal(estimateAim(0, { distance: 227.73 }).aimDegrees, 0);
  assert.equal(estimateAim(3, { distance: 0 }), null);
  assert.equal(estimateAim(NaN, { distance: 227.73 }), null);
});
const woodCells = JSON.parse(readFileSync(new URL('../280-8-woods.json', import.meta.url)));
const woodCases = JSON.parse(readFileSync(new URL('./woods-calc-cache.json', import.meta.url)));
for (const { club, shot, side, expected, ...input } of woodCases) {
  test(`${club} ${shot} ${side} ${input.distance}y matches the recalculated Special workbook`, () => {
    const answer = calculate(woodCells, { ...clubReferences[club], ...input, club, shot,
      mode: shotMode(shot), windSide: side });
    assert.equal(answer.error, undefined);
    for (const [key, value] of Object.entries(expected)) {
      assert.ok(Math.abs(answer[key] - value) < 1e-9, key);
    }
  });
}

test('club-specific defaults and saved edits remain separate after reopening', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  const profiles = createClubProfiles(storage);
  assert.deepEqual(profiles.load('1W'), { normal: 285, power: 303, card: 8, powerBonus: 10 });
  profiles.save('1W', { normal: '282', power: '299' });
  profiles.save('2W', { normal: '261', power: '279' });
  const reopened = createClubProfiles(storage);
  assert.deepEqual(reopened.load('1W'), { normal: '282', power: 299, card: '8', powerBonus: '9' });
  assert.deepEqual(reopened.load('2W'), { normal: '261', power: 279, card: '8', powerBonus: '10' });
  assert.deepEqual(reopened.load('3W'), { ...clubReferences['3W'], powerBonus: 10 });
});

test('2W and 3W reject incompatible profiles, range and broken source cells', () => {
  const baseline = { club: '2W', shot: 'toma', mode: 'power', ...clubReferences['2W'],
    distance: 242.35, elevation: 1.46, wind: 5, angle: 1.6, windSide: 'VF' };
  assert.match(calculate(woodCells, { ...baseline, club: '3W' }).error, /ยังไม่มีสูตร/);
  assert.match(calculate(woodCells, { ...baseline, normal: 280, power: 298 }).error, /ยังไม่มีสูตร/);
  assert.match(calculate(woodCells, { ...baseline, card: 6 }).error, /ยังไม่มีสูตร/);
  assert.match(calculate(woodCells, { ...baseline, distance: 210 }).error, /นอกช่วง/);
  assert.match(calculate(woodCells, { ...baseline, distance: 227.48 }).error, /หลังปรับ.*นอกช่วง/);
  const brokenCells = { ...woodCells, 'Calculadora!E12': ['binary', '/', ['value', 1], ['value', 0]] };
  assert.match(calculate(brokenCells, baseline).error, /สูตร Excel ให้ข้อผิดพลาด/);
});

test('Special 1W Tomahawk keeps verified core output when optional aim markers are invalid', () => {
  const shot = { club: '1W', shot: 'toma', mode: 'power', ...clubReferences['1W'],
    distance: 285, elevation: 0, wind: 9, angle: 90 };
  for (const windSide of ['VF', 'VB']) {
    const answer = calculate(cells, { ...shot, windSide });
    assert.equal(answer.error, undefined);
    assert.ok(Math.abs(answer.pb - 36.5665845733115) < 1e-9);
    assert.equal(answer.left, undefined);
    assert.equal(answer.right, undefined);
    assert.equal(formatPB4(answer.pb), '9.14');
  }
});
test('Dunk PB/4 matches the recalculated Special workbook in VF and VB', () => {
  const shot = { shot: 'dunk', mode: 'normal', normal: 280, power: 298, card: 8,
    distance: 230.83, elevation: 3.1, wind: 4, angle: 10 };
  for (const [windSide, expected, displayed] of [
    ['VF', 0.649774581791123, '0.65'], // Calculadora!I2
    ['VB', 0.681415386034092, '0.68'], // Calculadora!J2
  ]) {
    const answer = calculate(cells, { ...shot, windSide });
    assert.equal(answer.error, undefined);
    assert.ok(Math.abs(answer.pb / 4 - expected) < 1e-9, windSide);
    assert.equal(formatPB4(answer.pb), displayed);
  }
});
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
  test(`1W 285/295+8 has no verified ${shot} profile for either Excel wind side`, () => {
    assert.equal(currentOneWood.power - currentOneWood.card, 295);
    for (const windSide of ['VF', 'VB']) {
      const actual = { ...input, ...currentOneWood, club: '1W', shot, mode, windSide };
      assert.equal(workbookFor(actual), null);
      assert.deepEqual(calculate(cells, actual), { error: 'ยังไม่มีสูตรที่ตรวจสอบแล้วสำหรับชุดระยะไม้และโบนัสนี้' });
      assert.equal(workbookFor({ ...actual, ...clubReferences['1W'] }), '280-8');
    }
  });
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

test('Dunk Spin uses strict lower and upper remainder cutoffs for VF and VB', () => {
  const upper = 20 / 72 - 0.08;
  for (const [remainder, spin] of [
    [0.079999, 11], [0.08, 10], [upper, 10], [upper + 0.000001, 11],
  ]) {
    const read = excel(cells, { 'DUNK_1W!M15': remainder, 'DUNK_1W!N15': remainder });
    assert.equal(read('DUNK_1W!H19'), spin);
    assert.equal(read('DUNK_1W!H20'), spin);
  }
});

const spinSweep = JSON.parse(readFileSync(new URL('./dunk-spin-calc.json', import.meta.url)));
for (const { wind, angle, VF, VB } of spinSweep.cases) {
  test(`Dunk auto spin at wind ${wind}, angle ${angle}° matches workbook`, () => {
    const shotInput = { ...input, distance: spinSweep.distance, elevation: spinSweep.elevation,
      shot: 'dunk', mode: 'normal', wind, angle };
    const read = excel(cells, { 'Calculadora!B1': shotInput.distance, 'Calculadora!B2': shotInput.elevation,
      'Calculadora!B3': wind, 'Calculadora!B4': angle });
    for (const [windSide, expected, column, remainder, pin] of [
      ['VF', VF, 'I', 'M15', 'J13'], ['VB', VB, 'J', 'N15', 'J14'],
    ]) {
      for (const [key, address] of Object.entries({ percent: `Calculadora!${column}4`,
        pb: `Calculadora!${column}3`, power: `Calculadora!${column}5`, spin: `Calculadora!${column}6`,
        remainder: `DUNK_1W!${remainder}`, adjustedPin: `DUNK_1W!${pin}` })) {
        if (typeof expected[key] === 'number') {
          assert.ok(Math.abs(read(address) - expected[key]) < 1e-9, `${windSide} ${key}`);
        } else {
          assert.throws(() => read(address), undefined, `${windSide} ${key} workbook error`);
        }
      }
      const answer = calculate(cells, { ...shotInput, windSide });
      if (expected.adjustedPin < 42 || expected.adjustedPin > 250.35 ||
          expected.percent < 15 || expected.percent > 100 || typeof expected.power !== 'number') {
        assert.ok(answer.error, `${windSide} out of range`);
        assert.equal(answer.spin, undefined);
        continue;
      }
      assert.equal(answer.error, undefined, windSide);
      assert.equal(answer.spin, expected.spin, windSide);
      for (const key of ['percent', 'pb', 'power']) {
        assert.ok(Math.abs(answer[key] - expected[key]) < 1e-9, `${windSide} ${key}`);
      }
    }
  });
}

test('old totals migrate to the correct bonus, then recalculate from independent fields', () => {
  const data = new Map([['pangyaxlab.manual.clubProfile.v1:1W', '{"normal":"285","power":"304","card":"8"}']]);
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  const profiles = createClubProfiles(storage);
  assert.equal(profiles.load('1W').powerBonus, 11);
  profiles.save('1W', { normal: 286 });
  assert.equal(profiles.load('1W').power, 305);
  profiles.save('1W', { powerBonus: 10, card: 6 });
  assert.equal(createClubProfiles(storage).load('1W').power, 302);
  profiles.save('1W', { normal: '' });
  assert.equal(profiles.load('1W').normal, 286);
  assert.ok(Number.isNaN(powerShotRange({ normal: 285, powerBonus: -1, card: 8 })));
  assert.ok(Number.isNaN(powerShotRange({ normal: 285.5, powerBonus: 10, card: 8 })));
  assert.ok(Number.isNaN(totalToPowerBonus({ normal: 285, power: 290, card: 8 })));
});
