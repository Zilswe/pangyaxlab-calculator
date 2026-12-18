import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {calculateModel, slopeFromNew300Pixels} from './model-engine.mjs';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const models = new Map(read('./extra-models.json').map(model => [model.id, model]));
const scenarios = read('./engine-references.json');
assert.equal(scenarios.length,16,'the full workbook matrix must be present');
const counters = {scenarios:scenarios.length,fields:0,sourceRejections:0,maxError:0};

for (const {name,input,expected,pixels} of scenarios) {
  test(name + ' matches workbook recalculation', () => {
    const actualInput = {...input};
    if (pixels) {
      actualInput.slope = slopeFromNew300Pixels(pixels.values,pixels.direction);
      assert.ok(Math.abs(actualInput.slope-input.slope) < 1e-12, 'Home!D13');
      delete actualInput.slope;
      actualInput.slopePixels = pixels;
    }
    for (const [id,reference] of Object.entries(expected)) {
      const result = calculateModel(models.get(id), actualInput);
      const valid = Object.entries(reference).every(([k,v]) =>
        (k === 'hwi' && (v === null || v === 'ลาย')) || typeof v === 'number') &&
        reference.percent >= 0 && reference.percent <= 100;
      if (!valid) {
        assert.equal(result.status, 'Unsupported', id);
        counters.sourceRejections++;
        continue;
      }
      assert.notEqual(result.status, 'Unsupported', id + ': ' + result.reason);
      for (const [key,value] of Object.entries(reference)) {
        if (typeof value !== 'number') assert.equal(result[key], value, id + ' ' + key);
        else {
          const error = Math.abs(result[key] - value);
          assert.ok(error < 1e-8, `${id} ${key}: ${result[key]} != ${value}`);
          counters.maxError = Math.max(counters.maxError,error);
        }
        counters.fields++;
      }
    }
  });
}
test('integer Spin provenance is preserved for each workbook', () => {
  const inputs = {distance:224.42,height:-3.41,wind:4,angle:80.9};
  const newer = models.get('dunk300-s11-tail');
  assert.ok(Math.abs(calculateModel(newer,inputs).spin - 10.3112659224) < 1e-9);
  for (const spin of [10,11]) {
    const result = calculateModel(newer,{...inputs,spin});
    assert.equal(result.status,'Unsupported');
    assert.equal(result.caliper,undefined);
  }
  const legacy = models.get('legacy-dunk-s11-tail');
  const native = calculateModel(legacy,{...inputs,clubDistance:276});
  assert.equal(native.spin,10);
  assert.deepEqual(calculateModel(legacy,{...inputs,clubDistance:276,spin:10}),native);
  assert.equal(calculateModel(legacy,{...inputs,clubDistance:276,spin:11}).status,'Unsupported');
});

test.after(() => console.log(JSON.stringify(counters)));
