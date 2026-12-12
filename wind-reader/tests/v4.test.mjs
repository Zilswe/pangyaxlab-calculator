import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { angularError } from '../calibration.mjs';
import { imageDegrees } from '../vision.mjs';
import { compareShots, hypotheticalWind, manualWind } from '../v4/integration.mjs';

const observation = currentAngle => ({ status: 'Returned Angle', currentAngle });
const sheet = async name => JSON.parse(await readFile(new URL(`../v4/calculator-v1.5/${name}.json`, import.meta.url)));
const shot = { club: '1W', shot: 'dunk', normal: 280, distance: 230.83, elevation: -3.1, wind: 4 };
const propose = (angle, handedness = 'aligned', meaning = 'to') => hypotheticalWind(observation(angle), { handedness, meaning });

test('matrix preserves manual convention at cardinal, diagonal and sample angles', () => {
  const matrix = [[0, 0, 'VF'], [45, 45, 'VF'], [90, 90, 'VF'], [135, 45, 'VB'],
    [180, 0, 'VB'], [225, 45, 'VB'], [270, 90, 'VF'], [315, 45, 'VF'], [75, 75, 'VF'], [108.7, 71.3, 'VB']];
  for (const [dial, angle, windSide] of matrix) {
    const aligned = propose(dial);
    const from = propose(dial, 'aligned', 'from');
    const mirrored = propose(dial, 'mirrored');
    const reversedMirror = propose(dial, 'mirrored', 'from');
    assert.deepEqual(aligned, { ...manualWind(dial), verification: 'Unverified' });
    assert.equal(aligned.angle, angle);
    assert.equal(aligned.windSide, windSide);
    assert.equal(angularError(aligned.dial, from.dial), 180);
    assert.equal(mirrored.dial, Math.round(((360 - dial) % 360) * 10) / 10);
    assert.equal(angularError(reversedMirror.dial, mirrored.dial), 180);
  }
  assert.equal(manualWind(360).dial, 0);
  assert.equal(angularError(manualWind(359).dial, propose(1).dial), 2);
});

test('the head bearing points TO under the aligned hypothesis, and FROM reverses it', () => {
  const tail = { x: 30, y: 80 }, head = { x: 80, y: 30 };
  const imageAngle = imageDegrees(head.x - tail.x, head.y - tail.y);
  assert.equal(imageAngle, 45);
  assert.equal(propose(imageAngle).dial, 45);
  assert.equal(propose(imageAngle, 'aligned', 'from').dial, 225);
  assert.equal(hypotheticalWind(observation(45), { handedness: '', meaning: 'to' }), null);
  assert.equal(hypotheticalWind({ status: 'Abstained', currentAngle: 45 }, { handedness: 'aligned', meaning: 'to' }), null);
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
