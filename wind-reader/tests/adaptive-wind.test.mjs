import test from 'node:test';
import assert from 'node:assert/strict';
import {blueLagoon16,observedC,recommendWindAim,windDiagnostics} from '../v4/adaptive-wind.mjs';
import {calculateC} from '../v4/c-engine.mjs';
import {manualWind} from '../v4/integration.mjs';

const input={club:'1W',normal:302,shot:'dunk',mode:'normal',distance:219.5,elevation:-6.25,wind:6,aimSide:'right'};
const dial=68; // Synthetic geometry for regression. The user case has no measured bearing.
const spin=10;
const wind=manualWind(dial);
const calc=(i=input,w=wind,patch={})=>calculateC({...i,speed:i.wind,angle:w.angle,...patch});
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-12,`${a} ≠ ${b}`);
const offset=.04;
function fixture(day, patch={}, cOffset=offset) {
  const i={...input,distance:input.distance+day/10,...patch};
  const baseline=calc(i);
  const aim=calc(i,wind,{windAdjustment:cOffset}).aim;
  return {id:'fixture-'+day,at:new Date(Date.UTC(2026,0,day)).toISOString(),input:i,wind,
    actual:{club:i.club,normal:i.normal,aim,side:'right',spin,windDial:dial},
    predicted:{aim:baseline.aim},outcome:'holed',training:{confirmed:true},recording:{success:1,failure:0}};
}
const fixtures=Array.from({length:7},(_,i)=>fixture(i+1));

test('inverse C round trip, with no inference from the real case’s missing angle',()=>{
  const adjusted=calc(input,wind,{windAdjustment:offset});
  close(observedC(input.distance,input.wind,wind.angle,adjusted.aim),adjusted.final);
  assert.equal(observedC(blueLagoon16.distance,blueLagoon16.speed,null,blueLagoon16.actualAim),null);
  assert.equal(observedC(219.5,6,0,1.44),null);
  assert.equal(observedC(219.5,6,5,1.44),null);
});
test('nearby strong-wind samples pass a chronological holdout and only adjust Aim',()=>{
  const evidence=recommendWindAim(fixtures,input,wind,calc(),spin);
  assert.equal(evidence.train,4);
  assert.equal(evidence.validation,3);
  close(evidence.offset,offset);
  close(evidence.aim,calc(input,wind,{windAdjustment:offset}).aim);
  assert.ok(evidence.original>0);
  assert.ok(evidence.adaptive<1e-12);
  const report=windDiagnostics(fixtures);
  assert.equal(report[0].count,7);
  assert.ok(report[0].mae>0);
});
test('keep baseline with weak wind, one observation, duplicates, or different conditions',()=>{
  const fit=(rows,i=input,w=wind,baseline=calc(i,w),s=spin)=>recommendWindAim(rows,i,w,baseline,s);
  assert.equal(fit(fixtures,{...input,wind:2}).aim,undefined);
  assert.equal(fit(fixtures.slice(0,1)).aim,undefined);
  assert.equal(fit([...fixtures.slice(0,6),...Array(20).fill(fixtures[0])]).count,6);
  for (const i of [{club:'2W',normal:282},{distance:239,elevation:2},{wind:9},{aimSide:'left'}])
    assert.equal(fit(fixtures,{...input,...i}).aim,undefined);
  assert.equal(fit(fixtures,input,manualWind(112)).aim,undefined);
  assert.equal(fit(fixtures,input,wind,calc(),11).aim,undefined);
  assert.equal(fit(fixtures,input,wind,calc(input,wind,{heightAdjustment:.05})).aim,undefined);
});
test('missing confirmed bearing or a worsening validation day blocks calibration',()=>{
  const last=fixtures.at(-1);
  const missing={...last,actual:{...last.actual,windDial:null}};
  const rejected=recommendWindAim([...fixtures.slice(0,6),missing],input,wind,calc(),spin);
  assert.equal(rejected.count,6);
  assert.equal(rejected.aim,undefined);
  const miss=fixture(7,{},-.04);
  const conflict=recommendWindAim([...fixtures.slice(0,6),miss],input,wind,calc(),spin);
  assert.match(conflict.reason,/ไม่ผ่านชุดทดสอบ/);
  assert.equal(conflict.aim,undefined);
});
