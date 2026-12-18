import test from 'node:test';
import assert from 'node:assert/strict';
import { excelWind, selectShot } from './shot-selection.mjs';

test('the full dial preserves lateral direction before folding the workbook angle', () => {
  for (const [bearing, side, lateral, angle] of [
    [0, 'tail', null, 0], [45, 'tail', 'right', 45], [90, 'tail', 'right', 90],
    [135, 'head', 'right', 45], [180, 'head', null, 0], [225, 'head', 'left', 45],
    [270, 'tail', 'left', 90], [315, 'tail', 'left', 45], [360, 'tail', null, 0],
  ]) {
    assert.deepEqual(excelWind(bearing), {side, lateral, angle, crosswind: angle === 90});
  }
});

test('an OCR range can select only a profile at that distance', () => {
  const models = [{id:'1-5-head'}, {id:'1-17-head'}, {id:'dunk300-s11-head'}];
  const choice = {club:'2W', shot:'dunk', ps:0, spin:11, distance:300};
  assert.equal(selectShot(models, choice, 225).model.id, '1-17-head');
  assert.equal(selectShot(models, {...choice, club:'1W'}, 225).model.id, 'dunk300-s11-head');
  for (const [club, distance] of [['1W',302],['2W',282],['3W',262]]) {
    assert.equal(selectShot(models, {...choice,club,distance}, 225).model, undefined);
  }
});
