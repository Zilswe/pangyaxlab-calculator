import test from 'node:test';
import assert from 'node:assert/strict';
import { createDataStore } from '../capture-research/data.mjs';
import { KOOH, shotRange } from '../src/profile.mjs';
import { calculateEntered } from '../capture-research/calculation.mjs';

test('manual, assumption, calibration and OCR provenance remain distinct', () => {
  const data = createDataStore();
  data.setManual('distance', 224.42);
  data.observe('distance', '224.42', 0);
  assert.equal(data.snapshot().distance.selected.kind, 'manual');
  assert.equal(data.snapshot().distance.selected.value, 224.42);
  assert.equal(data.snapshot().distance.observation.status, 'uncertain');
  data.setManual('ground', 100, 'assumption');
  assert.equal(data.snapshot().ground.selected.kind, 'assumption');
  assert.throws(() => data.setManual('windAngle', 285, 'calibrated'));
  data.setManual('windAngle', 285, 'calibrated', 'การทดสอบที่ผู้ใช้ระบุ');
  assert.equal(data.snapshot().windAngle.selected.evidence, 'การทดสอบที่ผู้ใช้ระบุ');
  data.observe('windAngle', '75° image', null, 'fixture-cv');
  assert.equal(data.snapshot().windAngle.selected.value, 285);
  assert.equal(data.snapshot().windAngle.observation.origin, 'fixture-cv');
});

test('invalid values and unrecognized sources are rejected', () => {
  const data = createDataStore();
  assert.throws(() => data.setManual('windSpeed', 31));
  assert.throws(() => data.setManual('distance', Infinity));
  assert.throws(() => data.setManual('powerShot', '1PS'));
  assert.throws(() => data.observe('windAngle', '75', 101));
  assert.throws(() => data.observe('windAngle', '75', null, 'game-network'));
  data.setManual('distance', '  ');
  assert.equal(data.snapshot().distance.selected, null);
});

test('profile distances remain 281 and 299 yards', () => {
  assert.equal(shotRange(KOOH, false), 281);
  assert.equal(shotRange(KOOH, true), 299);
});

test('calculation consumes explicit inputs only, never OCR observations', () => {
  const data = createDataStore();
  data.observe('distance', '224.42', 90);
  assert.ok(calculateEntered(data.snapshot()).missing.includes('distance'));
  for (const [key, value] of Object.entries({ distance: 224.42, elevation: -3.41,
    windSpeed: 4, windAngle: 205, club: '1W', powerShot: 'power', ground: 100, spin: 0, curve: 0 })) data.setManual(key, value);
  const result = calculateEntered(data.snapshot());
  assert.equal(result.missing, undefined);
  assert.equal(result.assumedSlope, 0);
  assert.ok(Number.isFinite(result.result.shotPower));
});
