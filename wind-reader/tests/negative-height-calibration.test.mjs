import test from 'node:test';
import assert from 'node:assert/strict';
import { negativeHeightCalibration } from '../v4/negative-height-calibration.mjs';

test('Blue Lagoon 16 adjusts the original final Caliper without changing baseline outputs', () => {
  const baseline = Object.freeze({caliper: 250.83, percent: 89.2, pb: 3.2, spin: 7});
  const {original,correction,adjusted} = negativeHeightCalibration(baseline,-6.25,true);
  assert.equal(original,250.83);
  assert.equal(correction.toFixed(2),'-0.33');
  assert.equal(adjusted.toFixed(2),'250.50');
  assert.deepEqual(baseline,{caliper:250.83,percent:89.2,pb:3.2,spin:7});
});

test('OFF, flat and uphill shots have no correction', () => {
  const baseline = {caliper:250.83};
  assert.equal(negativeHeightCalibration(baseline,-6.25,false),null);
  for (const elevation of [0,-0,6.25,NaN]) {
    assert.equal(negativeHeightCalibration(baseline,elevation,true),null);
  }
  assert.equal(negativeHeightCalibration(undefined,-6.25,true),null);
  assert.equal(negativeHeightCalibration({error:'Unsupported'},-6.25,true),null);
  assert.equal(negativeHeightCalibration({caliper:.2},-6.25,true),null);
});
