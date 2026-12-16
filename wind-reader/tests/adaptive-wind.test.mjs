import test from 'node:test';
import assert from 'node:assert/strict';
import {blueLagoon16,observedC,recommendWindAim,windDiagnostics,windFeatures} from '../v4/adaptive-wind.mjs';
import {manualWind} from '../v4/integration.mjs';
import {observations,target,baseline,bearing,spin} from './adaptive-aim-fixtures.mjs';

const fit=(shots=observations(), patch={}, dial=bearing)=>recommendWindAim(shots,
  {...target,...patch},manualWind(dial),baseline,spin,'excel');

test('wind features resolve crosswind and longitudinal signs independently',()=>{
  const feature=dial=>windFeatures(target,manualWind(dial));
  assert.ok(feature(30)[1]>0 && feature(30)[2]>0);
  assert.ok(feature(150)[1]>0 && feature(150)[2]<0);
  assert.ok(feature(220)[1]<0 && feature(220)[2]<0);
  assert.ok(feature(330)[1]<0 && feature(330)[2]>0);
});

test('learns a bounded continuous adjustment with a chronological independent holdout',()=>{
  const result=fit();
  assert.equal(result.train,10);
  assert.equal(result.validation,4);
  assert.ok(result.adaptiveMae<result.originalMae*.90);
  assert.ok(result.correction>0 && result.correction<=.125);
  const unseen=fit(observations(),{wind:7.05,distance:219.6},103.5);
  assert.ok(Number.isFinite(unseen.aim));
  assert.notEqual(unseen.aim,result.aim);
});

test('insufficient evidence, duplicate conditions, unsupported target and weak holdout return Original',()=>{
  const rows=observations();
  assert.equal(fit(rows.slice(0,13)).aim,undefined);
  const repeat=rows.map(row=>({...row,input:rows[0].input,wind:rows[0].wind,
    actual:{...row.actual,windDial:rows[0].actual.windDial}}));
  assert.equal(fit(repeat).aim,undefined);
  const overlap=rows.map((row,i)=>i<10 ? row : {...row,input:rows[i-10].input,wind:rows[i-10].wind,
    actual:{...row.actual,windDial:rows[i-10].actual.windDial}});
  assert.equal(fit(overlap).excluded['เงื่อนไขทดสอบซ้ำกับชุดฝึก'],4);
  assert.equal(fit(overlap).aim,undefined);
  const copied=rows.slice(0,13);
  const copies=[...copied,...copied.map(row=>({...row,id:row.id+'-copy'}))];
  assert.equal(fit(copies).count,13);
  assert.equal(fit(copies).aim,undefined);
  for(const patch of [{wind:1},{wind:9},{club:'2W'},{normal:301},{distance:245},{elevation:-11}])
    assert.equal(fit(rows,patch).aim,undefined);
  const fails=rows.map((row,i)=>i<10 ? row : {...row,actual:{...row.actual,aim:baseline.aim-.12}});
  const rejected=fit(fails);
  assert.ok(rejected.adaptiveMae>rejected.originalMae);
  assert.equal(rejected.aim,undefined);
});

test('validation does not change coefficients or the cap and incomplete/manual reports are excluded',()=>{
  const rows=observations();
  const strong=rows.map((row,i)=>i<10 ? row : {...row,actual:{...row.actual,aim:row.actual.aim+.2}});
  assert.equal(fit(strong).correction,fit(rows).correction);
  const incomplete=rows.map((row,i)=>i!==0 ? row : {...row,actual:{...row.actual,windDial:null},wind:{...row.wind,source:'image'}});
  assert.equal(fit(incomplete).excluded['ยังไม่ยืนยันมุมลมจริง'],1);
  assert.equal(fit(incomplete).aim,undefined);
  assert.equal(observedC(blueLagoon16.distance,blueLagoon16.speed,null,blueLagoon16.actualAim),null);
  assert.equal(windDiagnostics(rows).reduce((sum,row)=>sum+row.count,0),14);
});
