import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { calculatePath, dunkNormal, screenshotWind } from '../v4/integration.mjs';
import { calculateWorkbook, workbookFor } from '../v4/calculator-v1.5/calculator.mjs';
import { estimatePlan } from '../v4/calculator-v1.5/universal-engine.mjs';
import { beyondNominalRange, engineRangeWarning, normalMismatch, normalProfile } from '../v4/shot-diagnostics.mjs';

const sample = {
  input: { club: '1W', shot: 'dunk', mode: 'normal', normal: 287, distance: 224.42, elevation: -3.41, wind: 4 },
  imageAngle: 208.4,
  // Field report, five attempts at the same settings. Aim side is observed.
  actual: { caliper: 259.7, spin: 10, aim: .50, side: 'right', lateral: 2, made: 5, attempts: 5 },
};
const load = async name => JSON.parse(await readFile(new URL(`../v4/calculator-v1.5/${name}.json`, import.meta.url)));

test('field sample #004 keeps Normal 287y and abstains on incompatible anchor spins', async () => {
  const wind = screenshotWind({ status: 'Returned Angle', currentAngle: sample.imageAngle }, 'aligned');
  assert.deepEqual(wind, { dial: 208.4, angle: 28.4, windSide: 'VB', crosswind: false, verification: 'Unverified' });
  const mirrored = screenshotWind({ status: 'Returned Angle', currentAngle: sample.imageAngle }, 'mirrored');
  assert.deepEqual(mirrored, { ...wind, dial: 151.6 });
  const input = dunkNormal(sample.input);
  assert.equal(input.normal, 287);
  assert.equal(workbookFor(input), null);
  const anchors = estimatePlan(input).anchors;
  assert.deepEqual(anchors.map(anchor => anchor.range), [286, 302]);
  const anchorResults = await Promise.all(anchors.map(async anchor => calculateWorkbook(await load(anchor.workbook),
    { ...input, normal: anchor.range, angle: wind.angle, windSide: wind.windSide }, anchor.workbook)));
  assert.deepEqual(anchorResults.map(row => row.spin), [sample.actual.spin, 11]);
  assert.ok(Math.abs((anchorResults[0].power - sample.actual.caliper) - .08333333333) < 1e-9);
  assert.ok(Math.abs((anchorResults[1].power - sample.actual.caliper) - 1.19444444444) < 1e-9);
  const result = await calculatePath(load, input, wind);
  assert.match(result.error, /Spin ของชุดอ้างอิงต่างกัน/);
  for (const key of ['percent', 'caliper', 'pb', 'spin', 'aim']) assert.equal(result[key], undefined);
  const differentProfile = await calculatePath(load, { ...input, normal: 285 }, wind);
  assert.equal(differentProfile.caliper.toFixed(2), '259.65');
  assert.equal(differentProfile.aim.side, null);
});

test('diagnostics distinguish Excel profiles, estimates, and supported reach', async () => {
  assert.deepEqual(normalProfile(sample.input), { type: 'Experimental', source: '286y / 302y' });
  assert.deepEqual(normalProfile({ ...sample.input, normal: 286 }), { type: 'Excel-verified', source: '286-6' });
  assert.deepEqual(normalProfile({ ...sample.input, club: '2W', normal: 260 }), { type: 'Excel-verified', source: '280-8-woods' });
  assert.equal(normalProfile({ ...sample.input, club: '3W' }), null);
  assert.equal(normalMismatch(287, 285, 'normal'), true);
  assert.equal(normalMismatch(287, 287, 'normal'), false);
  assert.equal(normalMismatch(287, 303, 'power'), false);
  assert.equal(beyondNominalRange(287, 287), false);
  assert.equal(beyondNominalRange(288, 287), true);
  const outOfRange = await calculatePath(load, { ...sample.input, normal: 280, distance: 260 },
    { angle: 28.4, windSide: 'VB' });
  assert.equal(engineRangeWarning(outOfRange.error), true);
  assert.equal(engineRangeWarning('Spin ของชุดอ้างอิงต่างกัน'), false);
});
