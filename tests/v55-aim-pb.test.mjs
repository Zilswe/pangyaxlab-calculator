import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { aimPbPresentation } from '../docs/wind-reader/v5/units.mjs';
import { evaluateClubShot } from '../docs/wind-reader/v5/club-engine.mjs';
import { excelWind } from '../docs/wind-reader/v5/shot-selection.mjs';
import { normalizeElevationOcr, validateCriticalPasses } from '../docs/wind-reader/v4/shot-hud.mjs';

const read = path => JSON.parse(readFileSync(new URL(path,import.meta.url)));
const models = ['models','extra-models'].flatMap(name => read('../docs/wind-reader/v5/'+name+'.json'));
const shot = (distance,direction,input) =>
  evaluateClubShot(models,{club:'1W',shot:'dunk',ps:0,spin:11,distance},direction,input,true);
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-8,`${a} vs ${b}`);

test('recalculated results validate source scaling and signed outputs on all three workbooks',()=>{
  const rows=read('./v55-scale-results.json');
  const maxError={};
  for (const row of rows) {
    const result=shot(row.distance,row.input.angle,row.input);
    assert.equal(result.model,row.model);
    for(const [field,value] of Object.entries(row.expected)) {
      near(result[field],value);
      maxError[field]=Math.max(maxError[field]??0,Math.abs(result[field]-value));
    }
    const display=aimPbPresentation(result,row.input.screenMultiplier);
    assert.deepEqual(display.signs,{pb:Math.sign(row.expected.pbScreen),aim:Math.sign(row.expected.aimScreen)});
    assert.equal(display.game.compensationSide,null);
    const base=shot(row.distance,row.input.angle,{...row.input,screenMultiplier:1});
    near(display.reference.pb,base.pbScreen);
    near(display.reference.aim,base.aimScreen);
    near(result.hwiCoefficient.value,base.hwiCoefficient.value);
  }
  console.log(JSON.stringify({workbooks:rows.length,maxError}));
});

test('sign and screen scale remain independent of the folded dashboard bearing',()=>{
  for(const range of [300,310,320]) {
    for(const wind of [0,4]) for(const slope of [-.25,0,.25]) {
      for(const bearing of [0,28,45,90,102,135,180,225,270,315,360]) {
        const input={distance:224.42,height:-3.41,wind,slope};
        const ref=shot(range,bearing,input);
        const scaled=shot(range,bearing,{...input,screenMultiplier:1.6});
        assert.notEqual(ref.status,'Unsupported',ref.reason);
        near(ref.caliper,scaled.caliper);
        near(ref.percent,scaled.percent);
        near(ref.spin,scaled.spin);
        const view=aimPbPresentation(scaled,1.6);
        near(view.reference.pb,ref.pbScreen);
        near(view.reference.aim,ref.aimScreen);
        near(view.workbook.aim,view.workbook.pb/(224.42/186)*.1);
        assert.equal(view.game.aim,null);
      }
    }
    for (const slope of [-.25,0,.25]) {
      const result=shot(range,45,{distance:224.42,height:-3.41,wind:0,slope});
      assert.deepEqual(aimPbPresentation(result,1).signs,{pb:Math.sign(slope),aim:Math.sign(slope)});
    }
    const ref={distance:224.42,height:-3.41,wind:4};
    assert.equal(excelWind(45).lateral,'right');
    assert.equal(excelWind(315).lateral,'left');
    near(shot(range,45,ref).pbScreen,shot(range,315,ref).pbScreen);
    assert.equal(aimPbPresentation(shot(range,45,ref),1).game.compensationSide,null);
  }
  assert.deepEqual(aimPbPresentation({pbScreen:0,aimScreen:-0},1).signs,{pb:0,aim:0});
  assert.equal(aimPbPresentation({pbScreen:1,aimScreen:1},0),null);
});

test('height normalization keeps signs and an explicit decimal separator, with no guessed punctuation',()=>{
  const pass = text => ({text:normalizeElevationOcr(text),confidence:92});
  for(const [text,value] of [['− 79 , 53 m',-79.53],['＋ 3 . 65 m',3.65],['0.00 m',0]]) {
    const result=validateCriticalPasses('elevation',[pass(text),pass(text)]);
    assert.equal(result.value,value);
  }
  assert.equal(validateCriticalPasses('elevation',[pass('-365 m'),pass('-365 m')]).value,null);
  assert.equal(validateCriticalPasses('elevation',[pass('-3.65 m'),pass('+3.65 m')]).reason,'OCR_CRITICAL_CONFLICT');
  assert.equal(validateCriticalPasses('elevation',[pass('-3.65'),pass('-3.65')]).value,null);
});
