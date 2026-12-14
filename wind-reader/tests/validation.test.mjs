import assert from 'node:assert/strict';
import test from 'node:test';
import { validationCases } from '../validation-fixtures.mjs';
import { validationReport, validationResult } from '../validation-metrics.mjs';

test('fixed dataset covers 32 directions at both native resolutions and all controls', () => {
  const fixtures = validationCases();
  assert.equal(fixtures.length, 200);
  assert.equal(new Set(fixtures.map(row => row.id)).size, 200);
  for (const width of [1895, 2796]) {
    const normal = fixtures.filter(row => row.group === 'normal' && row.width === width);
    assert.equal(normal.length, 32);
    assert.ok([0, 359, 1, 89, 91, 179, 181, 269, 271].every(angle => normal.some(row => row.expected.angle === angle)));
  }
  const negatives = fixtures.filter(row => row.group === 'control');
  assert.equal(negatives.length, 16);
  assert.ok(negatives.every(row => row.expected === null));
});

test('circular error, reversal, rejection and false acceptance have separate denominators', () => {
  const fixtures = validationCases();
  const normal = fixtures.find(row => row.expected?.angle === 359);
  const control = fixtures.find(row => row.group === 'control');
  const { x, y, radius } = normal.expected;
  const bounds = { x: x - radius, y: y - radius, size: 2 * radius };
  const wrap = validationResult(normal, { prediction: 1, score: 99, selected: true, bounds });
  const reversed = validationResult(normal, { prediction: 179, score: 98, selected: true, bounds });
  const refused = validationResult(normal, { reason: 'HUD_ARROW' });
  const falseAccept = validationResult(control, { prediction: 50, score: 98, selected: true, bounds });
  const wrongLocation = validationResult(normal, { prediction: 20, score: 93, selected: true,
    bounds: { ...bounds, x: 0 } });
  const report = validationReport([wrap, reversed, refused, falseAccept, wrongLocation]);
  assert.equal(wrap.error, 2);
  assert.equal(wrap.passed, true);
  assert.equal(reversed.reversal, true);
  assert.equal(refused.error, null);
  assert.equal(report.groups.normal.measured, 3);
  assert.equal(report.groups.normal.abstained, 1);
  assert.equal(report.groups.normal.locateRate, .5);
  assert.equal(report.groups.normal.median, 21);
  assert.equal(report.groups.normal.p95, 180);
  assert.equal(report.groups.normal.wrongLocations, 1);
  assert.equal(report.groups.control.falseAcceptRate, 1);
  assert.equal(report.meetsNormalTarget, false);
  assert.equal(report.qualityBands.at(-1).max, 180);
});

test('heavily occluded cases keep their true bearing and require abstention', () => {
  const fixture = validationCases().find(row => row.variation === 'bonus-heavy');
  const hidden = validationResult(fixture, { reason: 'ARROW_CENTER' });
  const { x, y, radius, angle } = fixture.expected;
  const incorrect = validationResult(fixture, { selected: true,
    bounds: { x: x - radius, y: y - radius, size: 2 * radius }, prediction: (angle + 6) % 360 });
  assert.equal(hidden.actual, angle);
  assert.equal(hidden.passed, true);
  assert.equal(incorrect.passed, false);
  assert.equal(incorrect.severe, true);
  const { occlusion } = validationReport([hidden, incorrect]);
  assert.equal(occlusion.withheld, 1);
  assert.equal(occlusion.severeErrors, 1);
  assert.equal(occlusion.falseAccepts, 1);
});
