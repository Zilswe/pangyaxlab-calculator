import assert from 'node:assert/strict';
import test from 'node:test';
import {solveNative} from '../docs/v84/research/v8/native-solver.mjs';

const input={club:'6I',range:144,shot:'dunk',ps:0,distance:131.15,height:1.93,
  wind:3,angle:286,lie:100,slope:0};
const close=(a,b,tolerance)=>assert.ok(Math.abs(a-b)<=tolerance,`${a} differs from ${b}`);

test('Iron reports the sampled on-line reach when legal spin and power fall short',()=>{
  const player={power:15,maxSpin:21,curve:0};
  const flat=solveNative(input,player);
  const tilted=solveNative({...input,nativeSlope:-13.5},player);
  assert.equal(flat.status,'Unsupported');
  assert.equal(tilted.status,'Unsupported');
  close(flat.reach.yards,128.9086,.001);
  close(tilted.reach.yards,129.6442,.001);
  assert.equal(tilted.reach.power,1);
  assert.equal(tilted.reach.spin,21);
});

test('the same Iron shot can fail flat and still have a valid solution with confirmed slope',()=>{
  const player={power:15,maxSpin:26,curve:0};
  const flat=solveNative(input,player);
  const tilted=solveNative({...input,nativeSlope:-13.5},player);
  assert.equal(flat.status,'Unsupported');
  close(flat.reach.yards,130.6843,.001);
  assert.equal(tilted.status,'Experimental');
  assert.equal(tilted.best.spin,26);
  close(tilted.best.caliper,143.7864,.001);
  assert.ok(tilted.best.miss<=.005);
});

test('an eligible profile keeps both solutions and supports a calm simulation internally',()=>{
  const player={power:61,maxSpin:26,curve:0};
  const flat=solveNative(input,player);
  const tilted=solveNative({...input,nativeSlope:-13.5},player);
  assert.equal(flat.status,'Experimental');
  assert.equal(tilted.status,'Experimental');
  close(flat.best.caliper,142.7175,.001);
  close(tilted.best.caliper,142.1544,.001);
  const calm=solveNative({...input,distance:90,wind:0},player);
  assert.equal(calm.status,'Experimental');
});
