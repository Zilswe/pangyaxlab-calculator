import assert from 'node:assert/strict';
import test from 'node:test';
import {finalSlopeCorrection} from '../docs/wind-reader/v5/final-slope.mjs';
import {nativeCrossing,prepareNative} from '../docs/research/v8/native-flight.mjs';
import {solveNative} from '../docs/research/v8/native-solver.mjs';
import {compareTomahawkSlope} from '../docs/research/v8/slope-comparison.mjs';

const tomahawk={club:'1W',shot:'tomahawk',ps:1,range:338,distance:235,height:-8,wind:4,angle:168,lie:100,slope:0,spin:5};
const reading={postWind:true,degrees:1,referenceAimDegrees:-.2};

test('legacy Tomahawk 0.93y/degree is constant over Power and excludes other ranges',()=>{
  const correction=powerPercent=>finalSlopeCorrection({club:'1W',shot:'tomahawk',ps:1,fullRange:338,
    tiltDegrees:1,powerPercent,currentSideYards:-.6});
  assert.deepEqual([50,65,85,100].map(power=>correction(power).correctionYards),[-.93,-.93,-.93,-.93]);
  for(const [club,fullRange] of [['1W',348],['2W',318],['3W',298]]) {
    assert.equal(finalSlopeCorrection({club,shot:'tomahawk',ps:1,fullRange,tiltDegrees:1,powerPercent:65}).status,'unsupported');
  }
});

test('source hypotheses re-solve the whole trajectory while retaining the same Spin',()=>{
  for (const [club,range] of [['1W',338],['2W',318],['3W',298]]) {
    const input={...tomahawk,club,range};
    const flat=solveNative(input).best;
    const result=compareTomahawkSlope(input,undefined,flat,reading);
    assert.equal(result.status,'Experimental');
    for(const row of result.rows) {
      assert.equal(row.solved.spin,flat.spin);
      assert.ok(row.solved.miss<=.005);
      assert.notEqual(row.solved.power,flat.power);
      assert.equal(Math.sign(row.atFixedControls.deltaX),-row.sign);
    }
    const reflected=compareTomahawkSlope(input,undefined,flat,{...reading,degrees:-reading.degrees});
    assert.deepEqual(result.rows[0].solved,reflected.rows[1].solved);
  }
});

test('Power affects native drift; guard rejects Dunk, unconfirmed frames and duplicate Slope',()=>{
  const base=prepareNative(tomahawk);
  const tilted={...base,nativeSlope:1,nativeSlopeYaw:.01};
  const delta=power=>nativeCrossing(tilted,5,power,.013).x-nativeCrossing(base,5,power,.013).x;
  assert.ok(Math.abs(delta(.8)-delta(.5))>.01);
  const flat=solveNative(tomahawk).best;
  assert.equal(compareTomahawkSlope({...tomahawk,shot:'dunk',ps:0},undefined,flat,reading).status,'Unsupported');
  assert.equal(compareTomahawkSlope(tomahawk,undefined,flat,{...reading,postWind:false}).status,'Unsupported');
  assert.equal(compareTomahawkSlope(tomahawk,undefined,flat,{...reading,referenceAimDegrees:null}).status,'Unsupported');
  assert.equal(compareTomahawkSlope({...tomahawk,physicsSlope:1},undefined,flat,reading).status,'Unsupported');
});
