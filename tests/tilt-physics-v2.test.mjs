import assert from 'node:assert/strict';
import test from 'node:test';
import {compareTilt} from '../docs/wind-reader/v5/tilt-physics-v2.mjs';

const request = (shot='tomahawk') => ({
  input:{club:'1W',shot,ps:shot==='tomahawk'?1:0,range:shot==='tomahawk'?338:320,
    distance:200,height:-8,wind:4,angle:168,lie:100,slope:0,physicsSlope:0},
  card:{power:66,spin:5,yards:-0.6},tiltConfirmed:true,tiltDegrees:1,
});

test('flat ground preserves the wind reference exactly for both methods',()=>{
  const result=compareTilt({...request(),tiltDegrees:0});
  assert.equal(result.baseline.sideYards,-0.6);
  for (const row of [result.legacy,result.physics]) {
    assert.equal(row.aimDegrees,result.baseline.aimDegrees);
    assert.equal(row.correctionYards,0);
  }
});

test('fixed Power and integer Spin show the signed disagreement without overwriting results',()=>{
  for (const shot of ['dunk','tomahawk']) {
    for (const sign of [-1,1]) {
      const input=request(shot);
      Object.freeze(input.card);
      Object.freeze(input.input);
      const result=compareTilt({...input,tiltDegrees:sign});
      assert.equal(result.baseline.sideYards,input.card.yards);
      assert.equal(Math.sign(result.legacy.correctionYards),-sign);
      assert.equal(Math.sign(result.physics.correctionYards),sign);
      assert.equal(result.physics.opposesUphill,true);
      assert.ok(Math.abs(result.physics.residualX)<=0.001);
    }
  }
});

test('requires post-wind confirmation and blocks a second Slope correction',()=>{
  const options=request();
  for (const key of ['slope','physicsSlope']) {
    const result=compareTilt({...options,input:{...options.input,[key]:1}});
    assert.equal(result.baseline.sideYards,-0.6);
    assert.equal(result.legacy.status,'Unsupported');
    assert.equal(result.physics.status,'Unsupported');
  }
  assert.equal(compareTilt({...options,tiltConfirmed:false}).physics.status,'Unsupported');
  assert.equal(compareTilt({...options,nativeSlope:-1}).physics.status,'Unsupported');
  assert.equal(compareTilt({...options,card:{...options.card,spin:22}}),null);
});
