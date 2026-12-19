import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { evaluateClubShot, effectiveDistance } from '../docs/wind-reader/v5/club-engine.mjs';

const read = path => JSON.parse(readFileSync(new URL(path,import.meta.url)));
const models = ['models','extra-models'].flatMap(name => read('../docs/wind-reader/v5/'+name+'.json'));
const rows = read('./v53-excel-references.json');
const choice = {club:'1W',shot:'dunk',ps:0,spin:null};
const readShot = (row,spin,group=row.group) => evaluateClubShot(
  models,{...choice,spin:group,distance:row.distance},row.input.angle,
  {...row.input,...(spin===undefined ? {} : {spin})},true);
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-8,`${a} vs ${b}`);

test('worksheet outputs and the unwrapped HWI match Calc on three workbooks',()=>{
  const maxError={};
  let oldDisplayError=0;
  for (const row of rows) {
    const result=readShot(row);
    assert.equal(result.model,row.model);
    assert.equal(result.hwiCoefficient.basis,row.model.startsWith('legacy')?'280':'new300/320-8');
    for (const [key,value] of Object.entries(row.expected)) {
      const actual=key==='hwiCoefficient'?result.hwiCoefficient.value:result[key];
      near(actual,value);
      maxError[key]=Math.max(maxError[key]??0,Math.abs(actual-value));
    }
    oldDisplayError=Math.max(oldDisplayError,Math.abs(result.hwi-row.expected.hwiCoefficient));
    const multiplier=row.input.screenMultiplier;
    near(result.sourceScale.sourcePb,row.expected.pbScreen/multiplier);
    near(result.sourceScale.sourceAngle,row.expected.aimScreen/multiplier);
    const base=readShot({...row,input:{...row.input,screenMultiplier:1}});
    near(base.hwiCoefficient.value,result.hwiCoefficient.value);
    near(base.pbScreen*multiplier,result.pbScreen);
    near(base.aimScreen*multiplier,result.aimScreen);
    for (const key of ['caliper','percent','spin']) near(base[key],result[key]);
  }
  console.log(JSON.stringify({calcCases:rows.length,maxError,oldHwiDisplayDifference:oldDisplayError}));
});

test('manual integer with Auto group uses the complete matching native 280 solution',()=>{
  const [normal,high]=rows.slice(-2);
  assert.equal(readShot(normal,undefined,null).playableSpin,10);
  for (const row of [normal,high]) {
    const result=readShot(row,row.expected.spin,null);
    assert.equal(result.model,row.model);
    assert.equal(result.playableSpin,row.expected.spin);
    assert.equal(result.spinGroup,row.group);
    for (const key of ['caliper','percent','spin','pbScreen','aimScreen']) near(result[key],row.expected[key]);
    near(result.hwiCoefficient.value,row.expected.hwiCoefficient);
  }
  assert.notEqual(normal.expected.caliper,high.expected.caliper);
  assert.notEqual(normal.expected.aimScreen,high.expected.aimScreen);
  assert.equal(readShot(high,30,11).status,'Unsupported');
  for (const spin of [10,11,10.5,-1,31]) assert.equal(readShot(rows[0],spin,null).status,'Unsupported');
  assert.equal(readShot(rows[0]).playableSpin,null);
});

test('dynamic coefficient is on the same source scale, with exact endpoints and guarded bounds',()=>{
  const input=rows[0].input;
  const low=readShot(rows[0]), high=readShot(rows[2]);
  const at=distance=>evaluateClubShot(models,{...choice,spin:11,distance},80.9,input,true);
  const middle=at(310);
  near(middle.hwiCoefficient.value,(low.hwiCoefficient.value+high.hwiCoefficient.value)/2);
  assert.equal(middle.method,'interpolation');
  assert.equal(middle.playableSpin,null);
  assert.equal(at(320).model,'1-5-tail');
  assert.equal(at(358).method,'extrapolation');
  assert.equal(at(359).status,'Unsupported');
  const head=evaluateClubShot(models,{...choice,spin:11,distance:310},99.1,input,true);
  assert.equal(head.hwiCoefficient,null);
  assert.equal(effectiveDistance({base:300,card:2,ps1:16},1),318);
});

test('range sweeps retain finite results and distinguish estimate from exact',()=>{
  const summary={};
  for(const [club,min,max] of [['1W',270,358],['2W',250,338],['3W',230,318]]) {
    let maxCaliperStep=0, previous;
    for (let distance=min;distance<=max;distance++) {
      const result=evaluateClubShot(models,{...choice,club,spin:11,distance},80.9,
        {...rows[0].input,distance:197.8,height:-2.5},true);
      assert.notEqual(result.status,'Unsupported',`${club} ${distance}: ${result.reason}`);
      assert.ok(result.percent>0&&result.percent<=100&&result.caliper<=distance);
      for (const key of ['pbScreen','aimScreen','spin']) assert.ok(Number.isFinite(result[key]));
      if(previous) maxCaliperStep=Math.max(maxCaliperStep,Math.abs(result.caliper-previous.caliper));
      previous=result;
    }
    summary[club]={ranges:max-min+1,maxCaliperStep};
  }
  console.log(JSON.stringify({continuitySweep:summary}));
});
