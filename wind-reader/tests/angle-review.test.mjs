import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewBearings} from '../screenshot-analysis.mjs';
import {screenshotWind} from '../v4/integration.mjs';

test('uncertain axis has opposing choices but no automatic bearing',()=>{
  const review=reviewBearings({reason:'ARROW_TIP',axis:12.3});
  assert.deepEqual(review,[12.3,192.3]);
  assert.equal(screenshotWind({status:'Abstained',review},'aligned'),null);
  assert.deepEqual(reviewBearings({degrees:320}),[320,140]);
});
test('do not propose bearings without an axis or from fragmented geometry',()=>{
  for(const reason of ['ARROW_CENTER','ARROW_FRAGMENT','ARROW_DISAGREEMENT','ARROW_MASK','ARROW_AXIS'])
    assert.deepEqual(reviewBearings({reason,degrees:57}),[]);
  assert.deepEqual(reviewBearings({reason:'ARROW_TIP',axis:null}),[]);
});
