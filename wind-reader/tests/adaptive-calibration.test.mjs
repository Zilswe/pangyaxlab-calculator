import test from 'node:test';
import assert from 'node:assert/strict';
import {calibrationContext,correctedResult,evaluateCalibration} from '../v4/adaptive-calibration.mjs';
import {validateShot,exportShots,importShots} from '../v4/shot-learning.mjs';

const input={club:'2W',normal:246,power:256,shot:'toma',mode:'power',powerBonus:10,card:0,
  distance:226.18,elevation:-2.5,wind:1};
const wind={dial:75.8,angle:75.8,windSide:'VF'};
const prediction={source:'Excel · Tomahawk H54',percent:85,caliper:220,spin:7,pb:3,
  aim:{aimDegrees:.26,side:'left'}};
const context=calibrationContext(input,wind,prediction);
function row(day,offset=.4){
  return validateShot({
    id:'shot-'+day, at:`2025-12-${String(day).padStart(2,'0')}T00:00:00Z`,
    input,wind,equipment:null,outcome:'holed',
    predicted:{...prediction,aim:.26,side:'left',anchorRange:null},
    actual:{club:'2W',normal:246,caliper:220+offset,spin:7,aim:.28,side:'left',power:85.2,lateral:null},
    training:{context,settings:{powerBonus:10,card:0},confirmed:true,depth:null,side:null},
    recording:{build:null,success:1,failure:0,inputSources:Object.fromEntries(
      ['club','normal','mode','distance','elevation','wind','windAngle'].map(k=>[k,'Manual']))},
  });
}
const rows=Array.from({length:7},(_,i)=>row(i+1));
test('chronological holdout checks each independent day and retains precision',()=>{
  const evidence=evaluateCalibration(rows,context);
  assert.equal(evidence.metrics.caliper.train,4);
  assert.equal(evidence.metrics.caliper.validation,3);
  for(const key of ['caliper','power','aim']){
    assert.equal(evidence.metrics[key].pass,true);
    assert.ok(evidence.metrics[key].baseline>0);
    assert.equal(evidence.metrics[key].adaptive,0);
  }
  const result=correctedResult(prediction,input,evidence);
  assert.equal(result.caliper,220.4);
  assert.equal(result.aim.aimDegrees,.28);
  assert.equal(result.aim.side,'left');
  assert.equal(result.spin,7);
  assert.equal(prediction.caliper,220);
  assert.equal(correctedResult(prediction,input,null).caliper,220);
});
test('separates clubs, shot, bonus, spin, aim side, wind and exact conditions',()=>{
  for(const patch of [{club:'1W'},{club:'3W'},{normal:247},{shot:'dunk'},{card:6},{powerBonus:11},
    {distance:226.19},{elevation:2.5},{wind:2}]){
    assert.equal(evaluateCalibration(rows,calibrationContext({...input,...patch},wind,prediction)).samples,0);
  }
  assert.equal(evaluateCalibration(rows,calibrationContext(input,{...wind,windSide:'VB'},prediction)).samples,0);
  for(const patch of [{spin:8},{aim:{aimDegrees:.26,side:'right'}}])
    assert.equal(evaluateCalibration(rows,calibrationContext(input,wind,{...prediction,...patch})).samples,0);
  assert.equal(calibrationContext(input,wind,{error:'Unsupported'}),null);
  assert.equal(calibrationContext(input,wind,{...prediction,anchors:[246,252]}),null);
});
test('duplicate, incomplete, unconfirmed, forged context and failed holdout do not qualify',()=>{
  assert.equal(evaluateCalibration([...rows.slice(0,6),...Array(50).fill(rows[0])],context).metrics.caliper.count,6);
  assert.equal(evaluateCalibration([...rows.slice(0,6),{...rows[0],id:'same-day'}],context).metrics.caliper.count,6);
  for(const training of [{...rows[6].training,confirmed:false},{...rows[6].training,settings:{card:8,powerBonus:10}}])
    assert.equal(evaluateCalibration([...rows.slice(0,6),{...rows[6],training}],context).samples,6);
  assert.equal(evaluateCalibration([...rows.slice(0,6),row(7,0)],context).metrics.caliper.pass,false);
  assert.equal(evaluateCalibration([row(1,100),...rows.slice(1)],context).metrics.caliper.pass,undefined);
  assert.equal(evaluateCalibration([...rows.slice(0,6),row(7,100)],context).metrics.caliper.pass,false);
});
test('JSON round-trip keeps new evidence and accepts existing V4.12 rows',()=>{
  const legacy={...rows[0]}; delete legacy.training;
  assert.equal(validateShot(legacy).training,undefined);
  assert.deepEqual(importShots(exportShots(rows,'json'),'json'),rows);
});

test('landing measurements preserve unknown and convert signed counts at configurable scale', async()=>{
  const {landingMeasurement} = await import('../v4/replay-evidence.mjs');
  assert.equal(landingMeasurement({yards:null,grids:null,scale:1.5}),null);
  assert.equal(landingMeasurement({yards:null,grids:-2,scale:1.5}),-3);
  assert.equal(landingMeasurement({yards:null,grids:.5,scale:2}),1);
  assert.equal(landingMeasurement({yards:0,grids:null,scale:1.5}),0);
  assert.throws(()=>landingMeasurement({yards:2,grids:2,scale:1.5}),/อย่างใดอย่างหนึ่ง/);
});
