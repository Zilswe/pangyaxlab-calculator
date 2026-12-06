import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateShot, errors, inputValid, completeness } from '../docs/history.mjs';
import { PROFILE, CASE_001 } from '../docs/physics.mjs';

const input = { ...PROFILE, ...CASE_001, powerShot: 0 };
const legacy = {
  id: 'example', created: '2026-01-01T00:00:00Z', input,
  actualPower: 200, actualAim: -0.59, actualLanding: 208,
  predictedLanding: 206, predictedPower: 230, predictedAim: -0.5,
  predictedReachable: true, outcome: 'hole', extra: 'preserve',
};

test('migrate legacy without inventing coordinates or dropping data', () => {
  const s = migrateShot(legacy);
  assert.equal(s.actualLandingX, null);
  assert.equal(s.predictedLandingX, null);
  assert.equal(s.actualLandingZ, 208);
  assert.equal(s.predictedLandingZ, 206);
  assert.equal(s.actualReference, 'unspecified');
  assert.equal(s.extra, 'preserve');
  assert.deepEqual(errors(s), { x: null, z: null, total: null });
  assert.equal(completeness(s), 'ข้อมูลยังไม่ครบ');
  assert.deepEqual(migrateShot(s), s);
});

test('compare X and Z only on common plane', () => {
  const s = { actualReference: 'hole-plane', actualLandingX: 4, predictedLandingX: 1,
    actualLandingZ: 214, predictedLandingZ: 210 };
  assert.deepEqual(errors(s), { x: 3, z: 4, total: 5 });
  assert.deepEqual(errors({ ...s, actualLandingX: null }), { x: null, z: 4, total: null });
  assert.deepEqual(errors({ ...s, actualReference: 'ground' }), { x: null, z: null, total: null });
});

test('reject malformed current input and actual power exceeding selected range', () => {
  const s = { ...migrateShot(legacy), sourceSchemaVersion: 2, actualReference: 'hole-plane' };
  assert.ok(inputValid(input));
  assert.throws(() => migrateShot({ ...s, input: { ...input, wind: 31 } }));
  assert.throws(() => migrateShot({ ...s, input: { ...input, control: 2.5 } }));
  assert.throws(() => migrateShot({ ...s, input: { ...input, elevation: -301 } }));
  assert.throws(() => migrateShot({ ...s, actualPower: 257.01 }));
  assert.doesNotThrow(() => migrateShot({ ...s, actualPower: 267, input: { ...input, powerShot: 10 } }));
  assert.throws(() => migrateShot({ ...s, hole: 19 }));
  assert.throws(() => migrateShot({ ...s, actualReference: 'unspecified' }));
  assert.throws(() => migrateShot({ ...s, predictedLandingX: Infinity }));
});

test('legacy abnormal values are preserved and flagged', () => {
  const s = migrateShot({ ...legacy, actualPower: 300 });
  assert.equal(s.actualPower, 300);
  assert.equal(completeness(s), 'ตรวจข้อมูลเดิม');
});
