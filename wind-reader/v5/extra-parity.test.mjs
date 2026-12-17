import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateModel } from './model-engine.mjs';

const read = file => JSON.parse(readFileSync(new URL(file, import.meta.url)));
const models = read('extra-models.json');
const references = read('extra-references.json');
assert.equal(references.length, 16);

for (const [index, reference] of references.entries()) {
  test(`${reference.model} source case ${index + 1}`, () => {
    const model = models.find(candidate => candidate.id === reference.model);
    const actual = calculateModel(model, reference.input);
    if (Object.values(reference.expected).some(value => typeof value === 'string' && value.startsWith('#'))) {
      assert.equal(actual.status, 'Unsupported');
      assert.equal(actual.caliper, undefined);
      return;
    }
    assert.equal(actual.status, 'Unverified', JSON.stringify(actual));
    for (const [name, expected] of Object.entries(reference.expected)) {
      assert.ok(Math.abs(actual[name] - expected) < 1e-9, `${name}: ${actual[name]} vs ${expected}`);
    }
  });
}

test('unverified spin and bonuses cannot produce Caliper', () => {
  const model = models.find(candidate => candidate.id === '6i-tail');
  const input = { distance: 75, height: -2, wind: 3, angle: 45 };
  for (const override of [{ spin: 7 }, { cardBonus: 8 }, { clubDistance: 161 }]) {
    assert.equal(calculateModel(model, { ...input, ...override }).status, 'Unsupported');
  }
});
