import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { calculateAdaptiveShot } from '../v4/adaptive-shot.mjs';
import { calculatePath, manualWind } from '../v4/integration.mjs';
import { calibrationEligibility, calibrationProposal, createShotLearning, exportShots, importShots, shotCorrections,
  summarizeShots, validateShot } from '../v4/shot-learning.mjs';
import { sample008, sample009 } from '../v4/field-validation.mjs';

const shot = { club: '1W', mode: 'normal', shot: 'dunk', normal: 289, distance: 224.42, elevation: -3.41, wind: 4 };
const load = async name => JSON.parse(await readFile(new URL(`../v4/calculator-v1.5/${name}.json`, import.meta.url)));
const wind = manualWind(208.4);
const record = {
  id: 'test-1', at: '2026-12-12T00:00:00.000Z', outcome: 'holed', input: shot, wind,
  predicted: { source: '280-8', percent: 90, caliper: 259.7, pb: 6, spin: 10, aim: .50, side: null, anchorRange: null },
  actual: { club: '1W', normal: 289, caliper: 260, spin: 11, aim: .55, side: 'right', power: null, lateral: null },
  equipment: null,
};

test('every integer from 280 to 302 preserves the existing engine result, with separate valid fallback candidates', async () => {
  for (let normal = 280; normal <= 302; normal++) {
    const input = { ...shot, normal };
    const { result, candidates } = await calculateAdaptiveShot(load, input, wind);
    assert.deepEqual(result, await calculatePath(load, input, wind));
    if (normal <= 286 || normal === 302) assert.deepEqual(candidates, []);
    else {
      assert.deepEqual(candidates.map(item => item.spin), [10, 11]);
      for (const item of candidates) assert.equal(item.percent, item.caliper / normal * 100);
    }
  }
  const { candidates } = await calculateAdaptiveShot(load, shot, wind);
  assert.equal(candidates[0].percent.toFixed(2), '89.89');
  assert.equal(candidates[1].percent.toFixed(2), '90.27');
  assert.equal(candidates[0].pb.toFixed(3), '6.827');
  assert.equal(candidates[1].pb.toFixed(3), '6.081');
  assert.deepEqual((await calculateAdaptiveShot(load, { ...shot, normal: 303 }, wind)).candidates, []);
});

test('profiles, shots, and versioned proposals persist and remain separated by range', () => {
  let value;
  const storage = () => ({ getItem: () => value, setItem: (_, text) => { value = text; } });
  const store = createShotLearning(storage);
  assert.equal(store.profile('1W').current, 289);
  store.setProfile('1W', 290, { powerBonus: null, cardBonus: 8, maxSpin: 28 });
  store.import([record, { ...record, id: 'test-2', outcome: 'left' },
    { ...record, id: 'test-3', predicted: { ...record.predicted, anchorRange: 286 } },
    { ...record, id: 'test-4', actual: { ...record.actual, normal: 287 } }]);
  assert.equal(calibrationProposal(store.shots(), '1W', 289).spin.count, 1);
  assert.equal(calibrationProposal(store.shots(), '1W', 290).spin.count, 0);
  store.saveCalibration('1W', 289);
  store.saveCalibration('1W', 289);
  assert.equal(store.equipment('1W', 289).active, 1);
  store.rollback('1W', 289);
  assert.equal(store.equipment('1W', 289).active, 0);
  assert.equal(createShotLearning(storage).profile('1W').previous, 289);
  assert.equal(createShotLearning(storage).equipment('1W', 290).maxSpin, 28);
  assert.equal(createShotLearning(storage).shots().length, 4);
  store.import([record]);
  assert.equal(store.shots().length, 4);
});

test('JSON and CSV round trip with validation and never store uploaded images', () => {
  for (const type of ['json', 'csv']) {
    const [parsed] = importShots(exportShots([{ ...record, screenshot: 'data:image/png;base64,AAAA' }], type), type);
    assert.equal(parsed.input.normal, 289);
    assert.equal(parsed.actual.side, 'right');
    assert.equal(parsed.screenshot, undefined);
    assert.throws(() => importShots(exportShots([{ ...record, actual: { ...record.actual, spin: 31 } }], type), type));
  }
});

test('reported field samples remain observations without a general correction', () => {
  const samples = [
    { id: '004', clubActual: 287, clubCalculator: 285, shots: 5, made: 5, caliper: 259.7, spin: 10, aim: .50, side: 'right' },
    { id: '005', clubActual: 285, clubCalculator: 285, shots: 18, made: 17, missedAim: .28, calculatedAim: .27 },
  ];
  assert.notEqual(samples[0].clubActual, samples[0].clubCalculator);
  assert.equal(samples[1].shots - samples[1].made, 1);
  assert.equal(calibrationProposal([], '1W', 289).aim.offset, null);
});

const recording = {
  build: 'e05cd942092a37bb0de612f4c099c1384829cf20', success: 4, failure: 2,
  inputSources: { club: 'OCR', normal: 'Profile', mode: 'OCR', distance: 'OCR', elevation: 'OCR', wind: 'Manual', windAngle: 'OCR' },
};

test('confirmed corrections preserve sign, withhold unknown direction and use actual normal', () => {
  const left = { ...record, actual: { ...record.actual, side: 'left' }, predicted: { ...record.predicted, side: 'right' } };
  assert.equal(shotCorrections(left).signedAim, -1.05);
  assert.equal(shotCorrections(record).signedAim, null);
  assert.equal(shotCorrections(record).aimMagnitude.toFixed(2), '0.05');
  assert.equal(shotCorrections(record).spin, 1);
  assert.equal(shotCorrections(record).power, 260 / 289 * 100);
  assert.equal(calibrationEligibility({ ...record, recording }), 'Eligible');
  assert.equal(calibrationEligibility({ ...left, actual: { ...left.actual, spin: null } }), 'Incomplete');
  assert.equal(calibrationEligibility({ ...record, actual: { ...record.actual, normal: 293 } }), 'ProfileMismatch');
  assert.equal(calibrationEligibility({ ...record, recording: { ...recording, success: 0 } }), 'NoConfirmedSuccess');
});

test('new history metadata round trips, validates counts and preserves legacy records', () => {
  for (const type of ['json', 'csv']) {
    const rows = importShots(exportShots([record, { ...record, id: 'v411', recording: { ...recording, eligibility: 'wrong' } }], type), type);
    assert.equal(rows[0].recording, undefined);
    assert.deepEqual(rows[1].recording, { ...recording, eligibility: 'Eligible' });
  }
  assert.throws(() => validateShot({ ...record, recording: { ...recording, failure: null } }));
  assert.throws(() => validateShot({ ...record, recording: { ...recording, success: 0, failure: 0 } }));
  assert.throws(() => validateShot({ ...record, recording: { ...recording, build: 'invalid' } }));
  let serialized;
  const storage = () => ({ getItem: () => serialized, setItem: (_, text) => { serialized = text; } });
  const store = createShotLearning(storage);
  store.import([record, { ...record, id: 'v411', recording }]);
  createShotLearning(storage).import([record, { ...record, id: 'v411', recording }]);
  assert.equal(createShotLearning(storage).shots().length, 2);
});

test('aggregates distinguish repetitions, conditions and unconfirmed results', () => {
  const rows = [sample008, sample009].map(({ aggregate, reference }) => ({
    course: reference.course, hole: reference.hole, input: reference, actual: reference.actual,
    predicted: reference.reportedPrediction, wind: { dial: reference.imageAngle, angle: reference.angle, windSide: reference.windSide },
    recording: { success: aggregate.made, failure: aggregate.attempts - aggregate.made },
  }));
  const field = summarizeShots(rows, { club: '1W', normal: 291, side: 'VB' });
  assert.deepEqual([field.total, field.success, field.failure, field.conditions, field.rate], [80, 80, 0, 2, 100]);
  assert.equal(field.errors.caliper.mae.toFixed(3), '0.635');
  assert.equal(field.errors.spin.count, 1);
  assert.equal(field.errors.signedAim.mae, null);
  assert.equal(summarizeShots(rows, { spin: 10, wind: 4 }).total, 30);
  const repeated = summarizeShots([{ ...record, recording }, { ...record, outcome: 'unknown', id: 'unknown' }]);
  assert.deepEqual([repeated.total, repeated.success, repeated.failure, repeated.unknown, repeated.conditions], [7, 4, 2, 1, 1]);
  assert.equal(repeated.rate.toFixed(2), '66.67');
});

test('switching saved club profiles preserves history and does not copy calibration', () => {
  let value;
  const storage = () => ({ getItem: () => value, setItem: (_, text) => { value = text; } });
  const store = createShotLearning(storage);
  const settings = { powerBonus: null, cardBonus: 8, maxSpin: 27 };
  store.import([record]);
  store.saveCalibration('1W', 289);
  store.setProfile('1W', 291, settings);
  store.setProfile('1W', 293, { ...settings, cardBonus: 6 });
  store.setProfile('2W', 260, settings);
  store.setProfile('3W', 240, settings);
  for (const range of [289, 291, 293]) {
    store.activateProfile('1W', range);
    assert.equal(createShotLearning(storage).profile('1W').current, range);
  }
  assert.equal(store.equipment('1W', 289).calibration.length, 1);
  assert.equal(store.equipment('1W', 293).calibration.length, 0);
  assert.equal(store.equipment('2W', 260).calibration.length, 0);
  assert.equal(store.equipment('3W', 240).calibration.length, 0);
  assert.deepEqual(store.profile('1W').upgrades.map(({ from, to }) => [from, to]), [[287, 289], [289, 291], [291, 293]]);
});
