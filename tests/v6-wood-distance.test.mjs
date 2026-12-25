import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {evaluateClubShot, effectiveDistance} from '../docs/wind-reader/v5/club-engine.mjs';

const models = ['models', 'extra-models'].flatMap(name =>
  JSON.parse(readFileSync(new URL(`../docs/wind-reader/v5/${name}.json`, import.meta.url))));
const conditions = {height: 0, wind: 2, slope: 0, lie: 100, screenMultiplier: 1, maxSpin:21};
const woods = [
  {club: '1W', shot: 'dunk', ps: 0, range: 300, supported: [65.25, 125.37, 165.74, 216.43, 245.69], rejected: [275.83]},
  {club: '2W', shot: 'dunk', ps: 0, range: 280, supported: [165.74, 216.43, 245.69], rejected: [65.25, 125.37, 275.83]},
  {club: '3W', shot: 'dunk', ps: 0, range: 260, supported: [65.25, 165.74, 216.43], rejected: [125.37, 245.69]},
  {club: '1W', shot: 'tomahawk', ps: 1, range: 318, supported: [65.25, 165.74, 216.43, 245.69, 275.83, 310.12], rejected: [125.37]},
  {club: '2W', shot: 'tomahawk', ps: 1, range: 298, supported: [65.25, 165.74, 216.43, 245.69, 275.83], rejected: [125.37, 310.12]},
  {club: '3W', shot: 'tomahawk', ps: 1, range: 278, supported: [65.25, 125.37, 216.43, 245.69, 275.83], rejected: [165.74, 310.12]},
];

test('remaining distance is independent of course, hole and shot number', () => {
  for (const {club, shot, ps, range, supported, rejected} of woods) {
    const choice = {club, shot, ps, spin: null, distance: range};
    for (const distance of supported) {
      const input = {...conditions, distance};
      const first = evaluateClubShot(models, choice, 80.9, input, true);
      const later = evaluateClubShot(models, choice, 80.9,
        {...input, course: 'Blue Lagoon', hole: 4, shotNumber: 3}, true);
      assert.deepEqual(later, first, `${club} ${shot} ${distance}y`);
      assert.notEqual(first.status, 'Unsupported', `${club} ${shot} ${distance}y`);
      assert.ok(first.percent > 0 && first.percent <= 100);
      assert.ok(Number.isFinite(first.caliper) && Number.isFinite(first.aimScreen));
    }
    for (const distance of rejected) {
      const result = evaluateClubShot(models, choice, 80.9, {...conditions, distance}, true);
      assert.equal(result.status, 'Unsupported', `${club} ${shot} ${distance}y`);
      assert.ok(result.reason);
    }
  }
});

test('saved wood distance includes Card and total PS once', () => {
  for (const [club, base] of [['1W', 300], ['2W', 280], ['3W', 260]]) {
    const kit = {base, card: 2, ps1: 18, ps2: 28};
    assert.deepEqual([0, 1, 2].map(ps => effectiveDistance(kit, ps)),
      [base, base + 20, base + 30], club);
  }
});

test('unmapped Normal Shot and other wood formulas remain explicit', () => {
  for (const club of ['1W', '2W', '3W']) {
    const result = evaluateClubShot(models,
      {club, shot: 'normal', ps: 0, spin: null, distance: 300}, 80.9,
      {...conditions, distance: 165.74}, true);
    assert.equal(result.status, 'Unsupported');
    assert.match(result.reason, /ไม่มีสูตร Excel/);
  }
});

test('height, wind bearing, lie and slope stay in the original wood model', () => {
  const choice = {club: '3W', shot: 'tomahawk', ps: 1, spin: 7, distance: 278};
  const base = {distance: 216.43, wind: 5, lie: 98, slope: 0};
  for (const height of [-80, -3.1, 0, 3.1, 20]) {
    const result = evaluateClubShot(models, choice, 134.2, {...base, height}, true);
    assert.ok(result.status === 'Unsupported' || result.model === 'toma278-s7-head');
    if (result.status === 'Unsupported') assert.ok(result.reason);
  }
  const uphill = evaluateClubShot(models, choice, 134.2, {...base, height: 3.1}, true);
  assert.equal(uphill.model, 'toma278-s7-head');
  assert.ok(Math.abs(uphill.caliper - 211.588888888889) < 1e-9);
  for (const bearing of [0, 45, 90, 135, 180, 225, 270, 315, 360]) {
    const result = evaluateClubShot(models, choice, bearing, {...base, height: 3.1}, true);
    assert.ok(result.status === 'Unsupported' || result.model?.startsWith('toma278-s7-'));
  }
});
