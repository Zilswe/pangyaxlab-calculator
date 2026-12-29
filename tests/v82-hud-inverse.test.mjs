import assert from 'node:assert/strict';
import test from 'node:test';
import {invertNativeSlope,normalizedGeometry,compareMappingFamilies} from '../scripts/lib/hud-inverse.mjs';
import {prepareNative} from '../docs/research/v8/native-flight.mjs';
import {solveNative} from '../docs/research/v8/native-solver.mjs';

test('ball-normalized span and rise are invariant to crop offset and uniform scale',()=>{
  const first=normalizedGeometry({x1:21,y1:44,x2:141,y2:50},150);
  const scaled=normalizedGeometry({x1:82,y1:99,x2:322,y2:111},300);
  assert.deepEqual(first,scaled);
  assert.equal(first.rise,.04);
  assert.ok(Math.abs(first.grade-.05)<1e-12);
  assert.equal(normalizedGeometry({x1:2,y1:1,x2:2,y2:9},100),null);
});

test('inverse replay recovers a known signed source slope at fixed native controls',()=>{
  const input={club:'1W',range:338,shot:'tomahawk',ps:1,distance:230,height:-9,wind:4,angle:145,lie:100,slope:0,spin:5};
  const config=prepareNative(input);
  for(const known of [-4,3]) {
    const {best}=solveNative({...input,nativeSlope:known});
    const recovered=invertNativeSlope(config,best,{mode:'pin'});
    assert.ok(Math.abs(recovered.root-known)<.06);
    assert.ok(Math.abs(recovered.cross(recovered.root).x)<.001);
  }
  const {best}=solveNative(input);
  assert.equal(invertNativeSlope(config,{...best,windAim:best.aim}).root,0);
});

test('same-setup repeats cannot create a held-out validation or a diameter-rise model',()=>{
  const sample=(group,root,power)=>({group,power,angleDegrees:.4,root,targetX:0,cross:s=>({x:s-root})});
  const a=sample('one',-2,.66),b=sample('one',-2.01,.67),c=sample('two',-3,.7);
  const one=compareMappingFamilies([a,b]);
  assert.equal(one.groups,1);
  assert.equal(one.usableForAutoAim,false);
  assert.ok(one.candidates.filter(row=>row.status==='Experimental').every(row=>row.gain<0 && row.heldOutMaxYards===null));
  assert.equal(one.candidates.find(row=>row.name==='diameterRise').status,'Unsupported');
  const two=compareMappingFamilies([a,b,c]);
  const model=two.candidates.find(row=>row.name==='normalizedGrade');
  assert.ok(model.heldOutMaxYards>model.fitMaxYards);
});
