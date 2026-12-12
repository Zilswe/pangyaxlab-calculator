import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { angularError } from '../calibration.mjs';
import { imageDegrees } from '../vision.mjs';
import { calculatePath, compareShots, dunkNormal, screenshotWind, manualWind } from '../v4/integration.mjs';

const observation = currentAngle => ({ status: 'Returned Angle', currentAngle });
const sheet = async name => JSON.parse(await readFile(new URL(`../v4/calculator-v1.5/${name}.json`, import.meta.url)));
const shot = { club: '1W', shot: 'dunk', normal: 280, distance: 230.83, elevation: -3.1, wind: 4 };
const propose = (angle, handedness = 'aligned') => screenshotWind(observation(angle), handedness);

test('TO uses the V1.5 dial for cardinal and sample angles under both axis mappings', () => {
  const matrix = [
    [0, 0, 0, 'VF', false], [90, 270, 90, 'VF', true],
    [180, 180, 0, 'VB', false], [270, 90, 90, 'VF', true],
    [205.7, 154.3, 25.7, 'VB', false],
    [75, 285, 75, 'VF', false], [108.7, 251.3, 71.3, 'VB', false],
  ];
  for (const [dial, mirrored, angle, windSide, crosswind] of matrix) {
    const expected = { angle, windSide, crosswind, verification: 'Unverified' };
    assert.deepEqual(propose(dial), { dial, ...expected });
    assert.deepEqual(propose(dial, 'mirrored'), { dial: mirrored, ...expected });
    assert.deepEqual(propose(dial), { ...manualWind(dial), verification: 'Unverified' });
  }
  assert.equal(manualWind(360).dial, 0);
  assert.equal(angularError(manualWind(359).dial, propose(1).dial), 2);
});

test('head bearing points TO and requires an axis selection and a returned angle', () => {
  const tail = { x: 30, y: 80 }, head = { x: 80, y: 30 };
  const imageAngle = imageDegrees(head.x - tail.x, head.y - tail.y);
  assert.equal(propose(imageAngle).dial, 45);
  assert.equal(screenshotWind(observation(45), ''), null);
  assert.equal(screenshotWind({ status: 'Abstained', currentAngle: 45 }, 'aligned'), null);
});

test('manual and screenshot use the same XLSX sheets, with only wind direction changing', async () => {
  const manual = manualWind(145.6);
  const both = await compareShots(sheet, shot, manual, propose(105));
  assert.equal(both.manual.percent.toFixed(2), '94.44');
  assert.notEqual(both.screenshot.percent, both.manual.percent);
  assert.ok(Math.abs(both.angularDifference - 40.6) < 1e-9);
  assert.equal(both.difference.pb, both.screenshot.pb - both.manual.pb);
  const identical = await compareShots(sheet, shot, manual, propose(145.6));
  assert.ok(Object.values(identical.difference).every(value => value === 0));
  const estimated = await compareShots(sheet, { ...shot, normal: 285 }, manual, propose(145.6));
  assert.match(estimated.screenshot.source, /280.*286/);
});

test('abstention, invalid angle or missing speed cannot fetch a fake screenshot shot', async () => {
  const names = [];
  const loader = name => { names.push(name); return sheet(name); };
  const absent = await compareShots(loader, shot, manualWind(145.6), null);
  assert.match(absent.screenshot.error, /ไม่มีมุม/);
  assert.equal(absent.difference, null);
  assert.equal(absent.angularDifference, null);
  assert.deepEqual(names, ['280-8']);
  names.length = 0;
  const missing = await compareShots(loader, { ...shot, wind: NaN }, manualWind(145.6), propose(105));
  assert.match(missing.manual.error, /ความเร็วลม/);
  assert.equal(missing.screenshot.error, missing.manual.error);
  assert.deepEqual(names, []);
  assert.equal(manualWind(-1), null);
  assert.equal(manualWind(NaN), null);
});

test('MVP accepts Dunk Normal exclusively and reports unsupported modes before missing fields', () => {
  assert.equal(dunkNormal({ ...shot, mode: 'normal', shot: '' }).shot, 'dunk');
  assert.match(dunkNormal({ mode: 'power', shot: 'toma' }).error, /Power Shot/);
  assert.match(dunkNormal({ ...shot, mode: 'normal', shot: 'cobra' }).error, /ท่านี้ยังไม่รองรับ/);
  assert.match(dunkNormal(shot).error, /ยังระบุโหมด/);
});

test('the V4 page uses the Special 280/8 club-specific Dunk columns in VF and VB', async () => {
  // Expected values from the original workbook recalculation in manual-v1/tools/woods-calc-cache.json.
  const cases = [
    ['2W', 260, 10, 82.590174017885, 215.222222222222, 1.82244737317184, 10],
    ['2W', 260, 170, 84.4294114245729, 219.555555555555, 1.88412436608447, 11],
    ['3W', 240, 10, 86.9303268939532, 208.666666666667, 2.28105441494654, 11],
    ['3W', 240, 170, 89.3096043186047, 214.666666666667, 2.37953075668728, 10],
  ];
  for (const [club, normal, angle, percent, caliper, pb, spin] of cases) {
    const input = dunkNormal({ ...shot, club, normal, mode: 'normal', distance: 182, elevation: 2.2 });
    const actual = await calculatePath(sheet, input, manualWind(angle));
    assert.equal(actual.source, '280-8-woods');
    assert.equal(actual.spin, spin);
    for (const [key, expected] of Object.entries({ percent, caliper, pb })) {
      assert.ok(Math.abs(actual[key] - expected) < 1e-9, club + ' ' + key);
    }
  }
});

test('unsupported woods and profiles cannot load a 1W table', async () => {
  const load = () => assert.fail('Unexpected workbook fetch');
  for (const [club, normal] of [['2W', 285], ['3W', 260], ['4W', 280]]) {
    const values = { ...shot, club, normal, mode: 'normal' };
    assert.ok(dunkNormal(values).error);
    assert.ok((await calculatePath(load, values, manualWind(20))).error);
  }
});
