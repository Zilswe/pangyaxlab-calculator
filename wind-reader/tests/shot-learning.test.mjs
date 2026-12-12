import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { calculateAdaptiveShot } from '../v4/adaptive-shot.mjs';
import { calculatePath, manualWind } from '../v4/integration.mjs';
import { calibrationProposal, createShotLearning, exportShots, importShots } from '../v4/shot-learning.mjs';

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
