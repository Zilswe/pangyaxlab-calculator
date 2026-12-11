import { compareGauge, gaugePowerPercent } from '../calibration-metrics.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculateWorkbook, workbookFor } from '../calculator.mjs';
import { calculateExperimental, blendSameSpin, estimatePlan } from '../universal-engine.mjs';
import { analyzeObservation, observations } from '../calibration-observations.mjs';
import { applyCalibration, calibrationKey, createCalibrationAdjustments } from '../calibration-adjustments.mjs';
import { windFromDirection } from '../geometry.mjs';
import { evaluateAimModels, studyExperimentalAim, studySpecialAim } from '../aim-calibration-study.mjs';
import { runUniversalBacktest } from './universal-backtest.mjs';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const load = async name => read(`../${name}.json`);
const fixtures = read('./profile-backtest-calc.json');
const sample = observations[0];

test('302y Dunk experimental anchor reproduces eight independently recalculated workbook cases', async () => {
  const book = await load('302-8-dunk');
  const rows = fixtures.filter(row => row.family === 'legacy' && row.normal === 302 && row.shot === 'dunk');
  assert.equal(rows.length, 8);
  for (const row of rows) {
    const [distance, elevation, wind, angle] = row.inputs;
    const input = { ...sample, normal: 302, distance, elevation, wind, angle, windSide: row.side };
    assert.equal(workbookFor(input), null);
    const direct = calculateWorkbook(book, input, '302-8-dunk');
    const estimated = await calculateExperimental(load, input);
    for (const [actual, expected] of [
      [direct.percent, row.result.percent], [direct.power, row.result.caliper], [direct.pb, row.result.pb],
      [estimated.percent, row.result.percent], [estimated.caliper, row.result.caliper], [estimated.pb, row.result.pb],
    ]) assert.ok(Math.abs(actual - expected) < 1e-9);
    assert.equal(estimated.spin, row.result.spin);
  }
});

test('experimental routing brackets the active range without extrapolating or routing other clubs and shots', async () => {
  for (const [normal, ranges] of [[281, [280, 286]], [286, [286]], [287, [286, 302]], [302, [302]]]) {
    assert.deepEqual(estimatePlan({ ...sample, normal }).anchors.map(anchor => anchor.range), ranges);
  }
  for (const altered of [{ normal: 279 }, { normal: 303 }, { normal: 285.1 }, { club: '2W' },
    { club: '3W' }, { shot: 'toma', mode: 'power' }]) {
    assert.ok((await calculateExperimental(load, { ...sample, ...altered })).error);
  }
  const upgraded = await calculateExperimental(load, { ...sample, normal: 290,
    distance: 236, elevation: 2, wind: 2, angle: 65, windSide: 'VF' });
  assert.equal(upgraded.spin, 11);
  assert.deepEqual(upgraded.anchors.map(anchor => anchor.range), [286, 302]);
  assert.match((await calculateExperimental(load, { ...sample, wind: 10 })).error, /อยู่นอกช่วง/);
  assert.match((await calculateExperimental(async () => null, sample)).error, /โหลด/);
});

test('interpolation keeps the actual wind column and refuses to mix Spin or extrapolate', async () => {
  const lower = { range: 280, percent: 90, caliper: 252, pb: 4, spin: 11 };
  const upper = { range: 286, percent: 92, caliper: 263, pb: 8, spin: 11 };
  assert.deepEqual(Object.values(blendSameSpin(lower, upper, 283)).slice(0, 4), [91, 257.5, 6, 11]);
  assert.equal(blendSameSpin(lower, { ...upper, spin: 10 }, 283), null);
  assert.equal(blendSameSpin(lower, upper, 279), null);
  const mixed = await calculateExperimental(load, { ...sample, distance: 214, elevation: 0, wind: 2, angle: 20, windSide: 'VF' });
  assert.match(mixed.error, /Spin/);
  const [vf, vb] = await Promise.all(['VF', 'VB'].map(windSide => calculateExperimental(load, { ...sample, windSide })));
  assert.equal(vf.spin, 11);
  assert.equal(vb.spin, 11);
  assert.notEqual(vf.pb, vb.pb);
});

test('LOPO reports exclusions, agreement failures and error metrics for each strategy', () => {
  const { folds, methods } = runUniversalBacktest(fixtures);
  assert.deepEqual(folds.map(row => [row.range, row.bracketed, row.spinMismatch, row.compared]),
    [[280, 0, 0, 0], [286, 8, 2, 4], [302, 0, 0, 0]]);
  assert.equal(methods.piecewise.cases, 4);
  assert.deepEqual(methods.globalLinear, methods.piecewise);
  assert.ok(Math.abs(methods.piecewise.metrics.pb.max - 0.13602496118) < 1e-9);
  assert.ok(methods.scaledCaliper.metrics.caliper.mae > methods.piecewise.metrics.caliper.mae);
  assert.ok(methods.percentCaliper.metrics.caliper.mae > methods.piecewise.metrics.caliper.mae);
});

test('calibration observations preserve provenance and reported Special values', async () => {
  const book = await load('280-8');
  assert.deepEqual(observations.map(shot => [shot.angle, shot.actual.spin, shot.actual.direction]),
    [[34.4, undefined, 'ซ้าย'], [23.3, 11, undefined], [82.8, undefined, 'ขวา'], [17.4, undefined, 'ขวา']]);
  for (const shot of observations) {
    const result = analyzeObservation(book, shot);
    assert.equal(result.referenceMatches, true);
    assert.equal(Number(result.lateralFromAim.toFixed(1)), shot.actual.lateralYards);
    assert.ok((await calculateExperimental(load, shot)).aim);
  }
});

test('calibration persists independently by range, shot, Spin and wind column', async () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  const settings = createCalibrationAdjustments(storage);
  const key = calibrationKey(sample, 11);
  assert.deepEqual(settings.load(key), { multiplier: 1, offset: 0 });
  assert.equal(settings.save(key, { multiplier: 0.801, offset: -0.65 }), true);
  assert.equal(settings.save(key, { multiplier: 0.8001, offset: 0.01 }), false);
  assert.equal(settings.save(key, { multiplier: 0.801, offset: 0.01 }), false);
  const reopened = createCalibrationAdjustments(storage);
  const saved = reopened.load(key);
  assert.deepEqual(saved, { multiplier: 0.801, offset: -0.65 });
  for (const [altered, spin] of [[{ normal: 287 }, 11], [{ shot: 'toma', mode: 'power' }, 11],
    [{ windSide: 'VF' }, 11], [{}, 10], [{ club: '2W' }, 11]]) {
    assert.deepEqual(reopened.load(calibrationKey({ ...sample, ...altered }, spin)), { multiplier: 1, offset: 0 });
  }
  const answer = await calculateExperimental(load, sample);
  const adjusted = applyCalibration(answer, sample, saved);
  assert.equal(adjusted.caliper, answer.caliper - 0.65);
  assert.equal(adjusted.lateralYards, answer.aim.lateralYards * 0.801);
  assert.ok(adjusted.aimDegrees < answer.aim.aimDegrees);
  assert.equal(applyCalibration(answer, sample, { multiplier: 1, offset: 30 }), null);
});

test('Shot 004 verifies the dial and keeps rounded and unrounded references distinct', async () => {
  const shot = observations.find(row => row.id === '004');
  assert.deepEqual(windFromDirection(shot.dial), { angle: 17.4, windSide: 'VB', crosswind: false });
  assert.equal(shot.actual.spin, undefined);
  const { model, delta } = analyzeObservation(await load('280-8'), shot);
  assert.equal(Number(model.percent.toFixed(2)), shot.reference.percent);
  assert.equal(model.spin, shot.reference.spin);
  assert.equal(shot.reference.pb4, shot.reference.pb / 4);
  assert.equal(model.pb4, model.pb / 4);
  assert.notEqual(model.pb4, shot.reference.pb4);
  assert.equal(Number(delta.lateralYards.toFixed(3)), 0.388);
});

test('aim Leave-One-Out fits only training shots and rejects mixed club ranges', () => {
  const rows = [1, 2, 3, 4].map((lateral, index) => ({
    ...sample, id: String(index + 1), lateral,
    actual: { lateralYards: 2 * lateral + 1, aimDegrees: 0 },
  }));
  const result = evaluateAimModels(rows);
  assert.equal(result.affine.lateral.max, 0);
  assert.deepEqual(result.affine.folds[0].parameters, { multiplier: 2, offset: 1 });
  const edited = rows.map((row, index) => index === 0 ? { ...row, actual: { lateralYards: 30, aimDegrees: 0 } } : row);
  assert.deepEqual(evaluateAimModels(edited).affine.folds[0].parameters, result.affine.folds[0].parameters);
  assert.equal(evaluateAimModels(rows.map((row, index) => index === 0 ? { ...row, normal: 286 } : row)), null);
});

test('aim comparison covers all four shots and excludes unsupported angular scenarios', async () => {
  const special = studySpecialAim(await load('280-8'));
  const experimental = await studyExperimentalAim(load);
  assert.equal(special.scenarioCount, 151);
  assert.equal(experimental.scenarioCount, 144);
  const expected = [[0.4521, 0.4404, 0.1417, 0.2429], [0.3170, 0.4448, 0.1315, 0.2492]];
  for (const [index, study] of [special, experimental].entries()) {
    assert.deepEqual(Object.values(study.nominal).map(score => Number(score.lateral.mae.toFixed(4))), expected[index]);
    assert.deepEqual(study.nominal.offset.folds.map(fold => fold.id), ['001', '002', '003', '004']);
    assert.ok(study.sensitivity.offset.lateralMae[0] < study.nominal.offset.lateral.mae);
    assert.ok(study.sensitivity.offset.lateralMae[1] > study.nominal.offset.lateral.mae);
  }
});

test('Engine 285y reports direct Shot 004 predictions and held-out Caliper corrections', async () => {
  const { engine } = await studyExperimentalAim(load);
  const baseline = engine.original.folds.find(fold => fold.id === '004');
  const corrected = engine.combined.folds.find(fold => fold.id === '004');
  assert.deepEqual([baseline.caliper, baseline.percent, baseline.angle, baseline.lateral, baseline.spin]
    .map(n => Number(n.toFixed(4))), [265.1944, 92.9423, 0.2842, 1.145, 10]);
  const training = engine.original.folds.filter(fold => fold.id !== '004');
  const expectedOffset = -training.reduce((sum, fold) => sum + fold.caliperError, 0) / training.length;
  assert.equal(corrected.caliperOffset, expectedOffset);
  assert.equal(corrected.percent, baseline.percent);
  assert.equal(corrected.spin, baseline.spin);
  assert.equal(corrected.actual.spin, undefined);
  assert.equal(Number(corrected.caliper.toFixed(3)), 264.828);
  assert.ok(engine.caliper.caliper.mae > engine.original.caliper.mae);
  assert.ok(engine.caliper.caliper.max < engine.original.caliper.max);
});

test('normal gauge conversion uses the active club denominator and keeps signed differences', () => {
  assert.equal(gaugePowerPercent(265.1, 285).toFixed(2), '93.02');
  assert.equal(gaugePowerPercent(265.1, 286).toFixed(2), '92.69');
  assert.equal(gaugePowerPercent(0, 285), 0);
  assert.equal(gaugePowerPercent(285, 285), 100);
  for (const [gauge, normal] of [[NaN, 285], [-1, 285], [286, 285], [265, 0], [265, Infinity]]) {
    assert.equal(gaugePowerPercent(gauge, normal), null);
  }
  assert.equal(compareGauge(262.8194, 262.9, 285).caliperError.toFixed(3), '-0.081');
  assert.equal(compareGauge(265.1944, 265.10, 285).percentagePointError.toFixed(3), '0.033');
});

test('Aim Offset is opt-in, keeps prior settings compatible and never changes direction or Spin', async () => {
  const answer = await calculateExperimental(load, { ...sample, aimSide: 'right' });
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  const key = calibrationKey(sample, answer.spin);
  data.set(key, JSON.stringify({ multiplier: 1, offset: 0 }));
  const store = createCalibrationAdjustments(storage);
  const original = applyCalibration(answer, sample, store.load(key));
  assert.deepEqual(original, applyCalibration(answer, sample,
    { multiplier: 1, offset: 0, aimOffset: -0.3, useAimOffset: false }));
  const adjustment = { multiplier: 1, offset: 0, aimOffset: -0.3, useAimOffset: true };
  assert.ok(store.save(key, adjustment));
  assert.equal(store.save(key, { ...adjustment, aimOffset: -0.301 }), false);
  const reopened = createCalibrationAdjustments(storage);
  assert.deepEqual(reopened.load(key), adjustment);
  for (const [other, spin] of [[{ normal: 286 }, 11], [{ windSide: 'VF' }, 11], [{}, 10],
    [{ club: '2W' }, 11], [{ shot: 'toma', mode: 'power' }, 11]]) {
    assert.equal(reopened.load(calibrationKey({ ...sample, ...other }, spin)).useAimOffset, undefined);
  }
  const reduced = applyCalibration(answer, sample, adjustment);
  assert.equal(reduced.caliper, original.caliper);
  assert.equal(reduced.lateralYards, original.lateralYards - 0.3);
  assert.ok(reduced.aimDegrees < original.aimDegrees);
  assert.equal(applyCalibration(answer, sample, { ...adjustment, aimOffset: -4 }).aimDegrees, 0);
  assert.equal(answer.spin, 11);
  assert.equal(answer.aim.side, 'right');
});

test('all four shot IDs use the reported gauge, active wind sector and unchanged predicted Spin', async () => {
  assert.deepEqual(observations.map(shot => [shot.id, shot.actual.caliper, shot.angle, shot.windSide]),
    [['001', 264.5, 34.4, 'VB'], ['002', 256, 23.3, 'VF'], ['003', 262.9, 82.8, 'VB'], ['004', 265.1, 17.4, 'VB']]);
  for (const [dial, angle, windSide] of [[34.4, 34.4, 'VF'], [145.6, 34.4, 'VB'],
    [197.4, 17.4, 'VB'], [342.6, 17.4, 'VF']]) {
    assert.deepEqual(windFromDirection(dial), { angle, windSide, crosswind: false });
  }
  const results = await Promise.all(observations.map(shot => calculateExperimental(load, shot)));
  assert.deepEqual(results.map(result => result.spin), [11, 11, 11, 10]);
});
