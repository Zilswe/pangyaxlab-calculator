import test from 'node:test';
import assert from 'node:assert/strict';
import {finalSlopeCorrection as calc} from '../docs/wind-reader/v5/final-slope.mjs';
const base={club:'1W',shot:'dunk',ps:0,fullRange:300,powerPercent:100,tiltDegrees:5};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9);
test('full 1W right low -> 4.65y left',()=>near(calc(base).correctionYards,-4.65));
test('left low reverses sign',()=>near(calc({...base,tiltDegrees:-5}).correctionYards,4.65));
test('flat neutral',()=>assert.equal(calc({...base,tiltDegrees:0}).correctionYards,0));
test('90% anchor',()=>near(calc({...base,powerPercent:90}).correctionYards,-4.65*.63));
test('1W 348y',()=>near(calc({...base,fullRange:348,tiltDegrees:1}).driftYards,1.0788));
test('2W and 3W',()=>{near(calc({...base,club:'2W',fullRange:280}).driftYards,4.2);near(calc({...base,club:'3W',fullRange:260}).driftYards,3.9)});
test('manual game offset: same direction and opposite',()=>{near(calc({...base,currentSideYards:-2}).finalSideYards,-6.65);near(calc({...base,currentSideYards:3}).finalSideYards,-1.65)});
test('never double count workbook slope',()=>assert.equal(calc({...base,legacySlope:1}).status,'unsupported'));
test('unknown special/iron blocked',()=>{assert.equal(calc({...base,shot:'spike'}).status,'unsupported');assert.equal(calc({...base,club:'6I'}).status,'unsupported')});
test('invalid numbers blocked',()=>{for(const p of [NaN,0,-1,101]) assert.equal(calc({...base,powerPercent:p}).status,'unsupported');assert.equal(calc({...base,tiltDegrees:NaN}).status,'unsupported')});
test('other power marks approximation',()=>assert.ok(calc({...base,powerPercent:80}).notes.some(n=>n.includes('นอกจุด'))));
test('PS marked experimental',()=>assert.ok(calc({...base,ps:1,fullRange:318}).notes.some(n=>n.includes('Power Shot'))));

test('ten degree bounds preserve signed reference scale',()=>{
  near(calc({...base,tiltDegrees:10}).correctionYards,-9.3);
  near(calc({...base,tiltDegrees:-10,currentSideYards:-3}).finalSideYards,6.3);
});

test('neutral and measured correction cover all clubs, shots and PS modes with either sign',()=>{
  const clubs=['1W','2W','3W',...Array.from({length:9},(_,i)=>`${i+1}I`),'PW','SW'];
  const shots=['dunk','normal','tomahawk','spike','double-tomahawk','double-spike','backspin','cobra','iron'];
  for (const club of clubs) for (const shot of shots) for (const ps of [0,1,2]) {
    const input={club,shot,ps,currentSideYards:-1};
    assert.equal(calc({...input,tiltDegrees:0}).finalSideYards,-1);
    for (const tiltDegrees of [-5,5]) {
      const result=calc({...input,tiltDegrees,measuredCorrectionYards:0.45});
      assert.equal(result.status,'manual');
      near(result.correctionYards,-Math.sign(tiltDegrees)*0.45);
      near(result.finalSideYards,-1+result.correctionYards);
    }
  }
});

test('missing models stay unsupported and a manual value cannot bypass the Slope guard',()=>{
  for (const club of ['1W','2W','3W','6I','PW']) for (const ps of [0,1,2]) {
    const input={...base,club,ps,shot:'spike'};
    assert.equal(calc(input).status,'unsupported');
    assert.equal(calc({...input,measuredCorrectionYards:0.4,legacySlope:0.1}).status,'unsupported');
    assert.equal(calc({...input,measuredCorrectionYards:-1}).status,'unsupported');
    const result=calc({...input,measuredCorrectionYards:0});
    assert.equal(result.status,'manual');
    assert.equal(result.correctionYards,0);
    assert.equal(result.finalSideYards,null);
  }
});
