import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {evaluateClubShot} from '../docs/wind-reader/v5/club-engine.mjs';
import {profiles,resolveSpinGroup,excelWind,actualSpinLimit} from '../docs/wind-reader/v5/shot-selection.mjs';
import {calculateModel} from '../docs/wind-reader/v5/model-engine.mjs';
const models=['models','extra-models'].flatMap(n=>JSON.parse(fs.readFileSync(new URL('../docs/wind-reader/v5/'+n+'.json',import.meta.url))));
const input={distance:220,height:0,wind:3,slope:0,lie:100,screenMultiplier:1,maxSpin:21};
const shot=(club='1W',distance=338,spin=null,angle=60,extra={})=>evaluateClubShot(models,{club,shot:'tomahawk',ps:1,distance,spin},angle,{...input,...extra},true);

test('stale Dunk group 11 resolves to Auto for both reported special-shot profiles',()=>{
 for(const [club,range,model]of [['1W',338,'1-9-tail'],['2W',318,'17-17-tail']]){
  const stale=shot(club,range,11),auto=shot(club,range),omitted=shot(club,range,undefined);
  assert.equal(stale.model,model);assert.notEqual(stale.status,'Unsupported');
  assert.equal(stale.spinGroupResolution.reset,true);
  for(const key of ['caliper','percent','spin','pbScreen','aimScreen'])assert.equal(stale[key],auto[key]);
  assert.equal(omitted.model,model);assert.equal(auto.formulaSelection.method,'exact');
  assert.ok(auto.spin<=21);
 }
 assert.equal(resolveSpinGroup({club:'1W',shot:'tomahawk',ps:1,spin:7}).reset,false);
});

test('Auto tries all exact groups; a first invalid table branch does not hide a valid source result',()=>{
 const result=evaluateClubShot(models,{club:'3W',shot:'dunk',ps:0,distance:260,spin:null},80.9,{...input,distance:65.25,wind:2},true);
 assert.equal(result.model,'dunk260-s30-tail');assert.ok(result.spin<21);
 assert.equal(result.formulaSelection.attempts.length,2);
 assert.equal(result.formulaSelection.attempts[0].usable,false);
 assert.equal(result.formulaSelection.attempts[1].usable,true);
});

test('real source errors, missing clubs/modes and cap violations stay explicit',()=>{
 const head=shot('1W',338,null,120);
 assert.equal(head.status,'Unsupported');assert.match(head.reason,/Index!K3/);
 assert.match(head.reason,/0–21/);assert.equal(head.caliper,undefined);
 const high=shot('1W',338,30);assert.equal(high.status,'Unsupported');assert.equal(high.caliper,undefined);
 for(const club of ['1W','2W','3W'])for(const name of ['double-spike','cobra']){
  const result=evaluateClubShot(models,{club,shot:name,ps:1,distance:338,spin:null},60,input,true);
  assert.equal(result.status,'Unsupported');assert.equal(result.field,'formula');
 }
 for(const [id,cell]of [['toma328-s30-tail','AA19'],['toma328-s30-head','AB19']]){
  const broken=calculateModel(models.find(m=>m.id===id),{...input,angle:60});
  assert.equal(broken.status,'Unsupported');assert.ok(broken.reason.includes(cell));
 }
 assert.equal(resolveSpinGroup({club:'1W',shot:'cobra',ps:1,spin:11}).choice.spin,null);
 assert.equal(actualSpinLimit({maxSpin:30}),21);assert.equal(actualSpinLimit({maxSpin:11}),11);assert.equal(actualSpinLimit(),21);
});

test('new300 double-toma is PS2 per Home R17, never PS1',()=>{
 const rows=profiles.filter(p=>p.id==='double-toma');assert.equal(rows.length,2);
 assert.ok(rows.every(p=>p.ps===2&&p.distance===328));
 for(const name of ['tomahawk','double-tomahawk']){
  const result=evaluateClubShot(models,{club:'1W',shot:name,ps:2,distance:328,spin:null},60,input,true);
  assert.equal(result.model,'double-toma-tail');assert.equal(result.formulaSelection.method,'exact');
 }
});

test('360 degree wind selection preserves source head/tail and left/right folding',()=>{
 for(let a=0;a<=360;a++){
  const wind=excelWind(a),b=a%360;
  assert.equal(wind.side,b>90&&b<270?'head':'tail');
  assert.equal(wind.lateral,b%180===0?null:b<180?'right':'left');
  assert.ok(wind.angle>=0&&wind.angle<=90);
  for(const [club,range]of [['1W',338],['2W',318]]){
   const result=shot(club,range,null,a);
   assert.equal(result.formulaSelection.wind,wind.side);
   if(result.status!=='Unsupported')assert.ok(result.spin>=0&&result.spin<=21);
  }
 }
});

test('independently recalculated workbook outputs match unmodified source evaluator',()=>{
 const fixture=JSON.parse(fs.readFileSync(new URL('./fixtures/v607/recalculated-workbooks.json',import.meta.url)));
 let checked=0,unsupported=0,maxError=0;
 for(const row of fixture.rows){
  const model=models.find(m=>m.id===row.model),actual=calculateModel(model,row.input);
  const valid=Object.entries(row.expected).every(([k,v])=>k==='hwi'||typeof v==='number'&&Number.isFinite(v))&&row.expected.percent>=0&&row.expected.percent<=100;
  if(!valid||model.status!=='compiled'){
   assert.equal(actual.status,'Unsupported',row.model);unsupported++;continue;
  }
  assert.notEqual(actual.status,'Unsupported',row.model+': '+actual.reason);
  for(const [key,value]of Object.entries(row.expected))if(typeof value==='number'){
   const error=Math.abs(actual[key]-value);maxError=Math.max(maxError,error);
   assert.ok(error<=1e-7*Math.max(1,Math.abs(value)),`${row.model} ${key}: ${actual[key]} vs ${value}`);checked++;
  }
 }
 console.log(JSON.stringify({sourceCases:fixture.rows.length,numericComparisons:checked,expectedUnsupported:unsupported,maxAbsoluteError:maxError}));
});
