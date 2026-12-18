import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { calculateModel } from './model-engine.mjs';
import { selectShot } from './shot-selection.mjs';

const read = file => JSON.parse(readFileSync(new URL(file, import.meta.url)));
const models = read('extra-models.json');
const references = read('dunk300-references.json');

test('1W Dunk Normal 300y matches the recalculated new300 Home sheet', () => {
  assert.equal(references.length, 4);
  for (const reference of references) {
    const actual = calculateModel(models.find(model => model.id === reference.model), reference.input);
    assert.notEqual(actual.status, 'Unsupported', JSON.stringify(actual));
    for (const [field, value] of Object.entries(reference.expected)) {
      if (value === null) assert.equal(actual[field], null, field);
      else assert.ok(typeof value === 'number' && Math.abs(actual[field] - value) < 1e-9, field);
    }
  }
});

test('the iPhone 300y case in Auto uses new300 s11 and keeps unmatched lengths unsupported', () => {
  const profile = {club:'1W', shot:'dunk', ps:0, spin:null, distance:300};
  const selected = selectShot(models, profile, 80.9);
  assert.equal(selected.model.id, 'dunk300-s11-tail');
  assert.equal(selectShot(models,profile,279.1).model.id,'dunk300-s11-tail');
  assert.equal(selectShot(models,profile,99.1).model.id,'dunk300-s11-head');
  assert.equal(selectShot(models,{...profile,distance:302},80.9).model,undefined);
});
