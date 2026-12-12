import assert from 'node:assert/strict';
import test from 'node:test';
import { describeRealResult, realReport } from '../real-regression.mjs';

const photo = { filename: 'Screenshot.png', width: 2796, height: 1290, status: 'Returned Angle',
  currentAngle: 107.5, location: 'Located', score: 83, thumb: 'private-image', crop: 'private-crop' };

test('a matched previous prediction only supplies regression difference', () => {
  const row = describeRealResult(photo, 'Real-01');
  assert.equal(row.baselineDimensionsMatch, true);
  assert.equal(row.previousAngle, 108.7);
  assert.ok(Math.abs(row.regressionDifference - 1.2) < 1e-9);
  assert.equal(row.groundTruthStatus, 'Unverified');
  assert.equal(row.angularError, null);
  assert.equal(describeRealResult(photo).previousAngle, null);
});

test('a grounded comparison requires a source, attestation and valid independent angle', () => {
  const angle = { angle: '359', source: 'Measured image bearing' };
  const north = { ...photo, currentAngle: 1 };
  assert.equal(describeRealResult(north, null, angle).groundTruthStatus, 'Unverified');
  assert.equal(describeRealResult(north, null, { ...angle, source: '', independent: true }).groundTruthStatus, 'Unverified');
  assert.equal(describeRealResult(north, null, { ...angle, angle: '361', independent: true }).groundTruthStatus, 'Unverified');
  const verified = describeRealResult(north, null, { ...angle, independent: true });
  assert.equal(verified.groundTruthStatus, 'Verified');
  assert.equal(verified.angularError, 2);
  assert.equal(verified.regressionDifference, null);
});

test('abstentions preserve reason; exported report contains no pixel data or invented accuracy', () => {
  const rejected = describeRealResult({ ...photo, status: 'Abstained', reason: 'ARROW_CENTER' }, 'Real-03',
    { angle: '315', independent: true, source: 'Manual reference' });
  assert.equal(rejected.currentAngle, null);
  assert.equal(rejected.regressionDifference, null);
  assert.equal(rejected.angularError, null);
  assert.equal(rejected.reason, 'ARROW_CENTER');
  const report = realReport([rejected]);
  assert.equal(report.baselineCases.filter(row => row.fixtureStatus === 'Missing Fixtures').length, 3);
  assert.equal(realReport([]).baselineCases.filter(row => row.fixtureStatus === 'Missing Fixtures').length, 4);
  assert.equal(JSON.stringify(report).includes('private-'), false);
  assert.ok(!('mae' in report));
});
