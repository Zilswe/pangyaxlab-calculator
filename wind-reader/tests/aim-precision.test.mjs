import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { aimStep, compareWindImages, lateralFromAim } from '../v4/aim-precision.mjs';
import { compareFieldPredictions, compareReportedShot, proposeFieldCalibration, sample006, sample007, sample008, sample009 } from '../v4/field-validation.mjs';
import { calculateAdaptiveShot } from '../v4/adaptive-shot.mjs';
import { screenshotWind } from '../v4/integration.mjs';
import { calibrationProposal, exportShots, importShots } from '../v4/shot-learning.mjs';
import { formatPB4 } from '../v4/calculator-v1.5/result-format.mjs';

test('#006 keeps 18/18 separate from the reported Aim interval and reproduces V4.8 precision', async () => {
  const { reference, aggregate } = sample006;
  assert.deepEqual([aggregate.made, aggregate.attempts, aggregate.usedManualAim], [18, 18, true]);
  assert.equal(reference.actual.aim, null);
  assert.deepEqual(reference.actual.aimRange, { min: 1.12, max: 1.15, side: 'right' });
  const observed = { status: 'Returned Angle', currentAngle: reference.imageAngle };
  const inputs = { ...reference, shot: 'dunk', mode: 'normal' };
  const load = async name => JSON.parse(await readFile(new URL(`../v4/calculator-v1.5/${name}.json`, import.meta.url)));
  const wind = screenshotWind(observed, 'aligned');
  const mirrored = screenshotWind(observed, 'mirrored');
  assert.deepEqual([wind.dial, wind.angle, wind.windSide], [279.4, 80.6, 'VF']);
  assert.deepEqual(mirrored, { ...wind, dial: 80.6 });
  const calculated = await calculateAdaptiveShot(load, inputs, wind);
  assert.deepEqual(calculated, await calculateAdaptiveShot(load, inputs, mirrored));
  const result = calculated.result;
  assert.equal(result.caliper.toFixed(2), '256.14');
  assert.equal(result.pb.toFixed(3), '13.518');
  assert.equal(result.spin, 11);
  assert.ok(Math.abs(result.aim.aimDegrees - 1.1502428058637126) < 1e-12);
  assert.ok(Math.abs(result.aim.lateralYards - 4.505954488129584) < 1e-12);
  assert.equal(result.aim.side, null);
});

test('explicit hundredth-degree edits do not quantize a precise value or a lateral estimate', () => {
  assert.equal(aimStep(1.12, 1), 1.13);
  assert.equal(aimStep(1.1443, -1), 1.1343);
  assert.equal(aimStep(0, -1), 0);
  assert.equal(aimStep(180, 1), 180);
  assert.equal(aimStep(null, 1), null);
  assert.equal(lateralFromAim(224.42, 1.12).toFixed(2), '4.39');
  assert.equal(lateralFromAim(224.42, 1.15).toFixed(2), '4.51');
  assert.equal(compareWindImages({ status: 'Returned Angle', currentAngle: 359 }, { status: 'Returned Angle', currentAngle: 1 }), 2);
  assert.equal(compareWindImages({ status: 'Abstained' }, { status: 'Returned Angle', currentAngle: 1 }), null);
});

test('Aim intervals and full precision survive existing JSON/CSV history format without biasing calibration', () => {
  const row = {
    id: 'test-006', at: '2026-12-12T00:00:00.000Z', outcome: 'holed',
    input: { club: '1W', shot: 'dunk', mode: 'normal', normal: 289, distance: 224.42, elevation: -3.41, wind: 4 },
    wind: { dial: 279.4, angle: 80.6, windSide: 'VF', source: 'image', imageAngle: 279.4, axis: 'aligned' },
    predicted: { source: 'test', percent: 88, caliper: 256.14, pb: 13.518, spin: 11, aim: 1.1502428058637126,
      side: null, lateral: 4.505954488129584, anchorRange: null },
    actual: { club: '1W', normal: 289, caliper: 256.1, spin: 11, aim: null, side: null, power: null, lateral: null,
      aimRange: { min: 1.12, max: 1.15, side: 'right' } },
    equipment: null,
  };
  for (const type of ['json', 'csv']) {
    assert.deepEqual(importShots(exportShots([row], type), type), [row]);
    const bad = { ...row, actual: { ...row.actual, aimRange: { min: 1.15, max: 1.12, side: 'right' } } };
    assert.throws(() => importShots(exportShots([bad], type), type));
  }
  assert.equal(calibrationProposal([row], '1W', 289).aim.count, 0);
});

test('#007 uses the V4.8 anchors separately, with absolute errors to an Aim interval', async () => {
  const { reference, aggregate } = sample007;
  assert.notEqual(sample006.reference.wind, reference.wind);
  assert.equal(aggregate.made, 18);
  assert.equal(reference.actual.aim, null);
  const load = async name => JSON.parse(await readFile(new URL(`../v4/calculator-v1.5/${name}.json`, import.meta.url)));
  const wind = screenshotWind({ status: 'Returned Angle', currentAngle: reference.imageAngle }, 'aligned');
  assert.deepEqual([wind.angle, wind.windSide], [5.2, 'VF']);
  const { result, candidates } = await calculateAdaptiveShot(load, { ...reference, shot: 'dunk', mode: 'normal' }, wind);
  assert.match(result.error, /Spin ของชุดอ้างอิงต่างกัน/);
  assert.deepEqual(candidates.map(row => ({ range: row.range, source: row.source, spin: row.spin,
    caliper: Number(row.caliper.toFixed(2)), aim: Number(row.aim.aimDegrees.toFixed(2)) })), reference.reportedPredictions);
  const [ultimate, chopper] = compareFieldPredictions(reference.actual, candidates);
  assert.equal(ultimate.caliperError.toFixed(2), '1.08');
  assert.equal(ultimate.aimError.toFixed(4), '0.0055');
  assert.equal(ultimate.spinMatch, false);
  assert.equal(chopper.caliperError.toFixed(2), '1.40');
  assert.equal(chopper.aimError, 0);
  assert.equal(chopper.direction, 'unknown');
  const proposal = proposeFieldCalibration([ultimate, chopper]);
  assert.equal(proposal.source, 'My_ChoppeR 302/+8');
  assert.equal(proposal.caliperOffset.toFixed(2), '-1.40');
  assert.equal(proposal.aimOffset, null);
  assert.equal(proposal.conditions, 1);
  assert.equal(proposeFieldCalibration([ultimate, { ...chopper, direction: 'mismatch' }]), null);
});

test('#008 preserves the 291y field observation and matches the recorded baseline candidate', async () => {
  const { baseline, aggregate, reference } = sample008;
  const { actual, reportedPrediction, reportedMiss } = reference;
  assert.equal(baseline, '9038fe0885c5');
  assert.deepEqual([aggregate.made, aggregate.attempts, actual.side, reportedMiss.aim], [30, 30, 'right', 0.60]);
  assert.equal((100 * actual.caliper / reference.normal).toFixed(4), actual.power.toFixed(4));
  const wind = screenshotWind({ status: 'Returned Angle', currentAngle: reference.imageAngle }, 'aligned');
  assert.deepEqual([wind.angle, wind.windSide], [reference.angle, reference.windSide]);
  const load = async name => JSON.parse(await readFile(new URL(`../v4/calculator-v1.5/${name}.json`, import.meta.url)));
  const { result, candidates } = await calculateAdaptiveShot(load, reference, wind);
  assert.match(result.error, /Spin ของชุดอ้างอิงต่างกัน/);
  const chopper = candidates.find(row => row.source === reportedPrediction.source);
  assert.deepEqual([chopper.caliper.toFixed(2), chopper.percent.toFixed(2), chopper.spin, chopper.pb.toFixed(3),
    chopper.aim.aimDegrees.toFixed(2), chopper.aim.lateralYards.toFixed(2), chopper.aim.side],
  [reportedPrediction.caliper.toFixed(2), reportedPrediction.power.toFixed(2), reportedPrediction.spin,
    reportedPrediction.pb.toFixed(3), reportedPrediction.aim.toFixed(2), reportedPrediction.lateral.toFixed(2),
    reportedPrediction.side]);
  const delta = compareReportedShot(actual, reportedPrediction);
  assert.deepEqual([delta.caliper.toFixed(2), delta.power.toFixed(4), delta.spin, delta.aim.toFixed(2), delta.lateral.toFixed(2)],
    ['-1.24', '-0.4254', 0, '-0.05', '-0.21']);
});

test('#009 reproduces the baseline and retains unknown measured Power and Spin', async () => {
  const { aggregate, baseline, reference } = sample009;
  const { actual, reportedPrediction: predicted } = reference;
  assert.equal(baseline, sample008.baseline);
  assert.deepEqual([aggregate.made, aggregate.attempts, actual.side, actual.spin, actual.assumedSpin],
    [50, 50, 'left', null, 11]);
  assert.equal(reference.normal, sample008.reference.normal);
  assert.notEqual(reference.course, sample008.reference.course);
  assert.notEqual(reference.wind, sample008.reference.wind);
  const wind = screenshotWind({ status: 'Returned Angle', currentAngle: reference.imageAngle }, 'aligned');
  assert.deepEqual([wind.angle, wind.windSide], [20.9, 'VB']);
  const load = async name => JSON.parse(await readFile(new URL(`../v4/calculator-v1.5/${name}.json`, import.meta.url)));
  const { result } = await calculateAdaptiveShot(load, reference, wind);
  assert.deepEqual([result.source, result.percent.toFixed(2), result.caliper.toFixed(2), result.pb.toFixed(3),
    formatPB4(result.pb), result.spin, result.aim.aimDegrees.toFixed(2), result.aim.lateralYards.toFixed(2)],
  [predicted.source, predicted.power.toFixed(2), predicted.caliper.toFixed(2), predicted.pb.toFixed(3),
    predicted.pb4.toFixed(2), predicted.spin, predicted.aim.toFixed(2), predicted.lateral.toFixed(2)]);
  const delta = compareReportedShot(actual, predicted);
  assert.deepEqual([delta.caliper.toFixed(2), delta.aim.toFixed(2), delta.lateral.toFixed(2), delta.power, delta.spin],
    ['-0.03', '-0.01', '-0.03', null, null]);
});
