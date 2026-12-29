import assert from 'node:assert/strict';
import test from 'node:test';
import {nativeSlopeFor,findShot,solveV7} from '../docs/research/v7/solver.mjs';
import {advancedInput} from '../docs/wind-reader/v5/advanced-solver.mjs';
import {simulateAdvanced} from '../docs/wind-reader/v5/advanced-flight.mjs';

const input={club:'1W',shot:'tomahawk',ps:1,range:338,distance:235,height:-8,wind:4,angle:170,lie:100,slope:0,spin:5};

test('HUD scale needs confirmed frame and evidence, and source scalar is explicit',()=>{
  assert.equal(nativeSlopeFor({kind:'hud',value:1,frame:'post-wind'}),null);
  assert.equal(nativeSlopeFor({kind:'hud',value:1,signedScale:1}),null);
  assert.equal(nativeSlopeFor({kind:'hud',value:0,frame:'post-wind'}),0);
  assert.equal(nativeSlopeFor({kind:'hud',value:1,frame:'post-wind',signedScale:-1}),-Math.tan(Math.PI/180)/0.00875);
  assert.equal(nativeSlopeFor({kind:'source',value:1}),1);
  assert.equal(solveV7({...input,slope:1},{kind:'source',value:1}).status,'Unsupported');
  assert.equal(solveV7({...input,spin:22},{kind:'source',value:1}).status,'Unsupported');
});

test('warm solving uses the same tilted trajectory and meets V6 residual tolerance',()=>{
  const flight=advancedInput({...input,physicsSlope:0});
  const seed=findShot(flight,input.spin,null).solution;
  assert.ok(seed);
  for (const slope of [-1,0,1]) {
    const result=solveV7(input,{kind:'source',value:slope},seed);
    assert.equal(result.status,'Experimental');
    const crossing=simulateAdvanced({...flight,slope,spin:input.spin},result.power,result.aim);
    const miss=Math.hypot(crossing.x/3.2,crossing.z/3.2-input.distance);
    assert.ok(miss<=0.005);
    assert.equal(result.caliper,result.power*input.range);
  }
});
