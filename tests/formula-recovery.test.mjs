import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {evaluateClubShot,recommendClubs} from '../docs/wind-reader/v5/club-engine.mjs';
import {parametricShot} from '../docs/wind-reader/v5/parametric-engine.mjs';
import {calculateModel} from '../docs/wind-reader/v5/model-engine.mjs';
import {recoveredModel} from '../docs/wind-reader/v5/formula-recovery.mjs';
import {profiles,excelWind} from '../docs/wind-reader/v5/shot-selection.mjs';
const read=n=>JSON.parse(fs.readFileSync(new URL(n,import.meta.url)));
const exactModels=['models','extra-models'].flatMap(n=>read('../docs/wind-reader/v5/'+n+'.json'));
const models=[...exactModels,read('../docs/wind-reader/v5/1w-toma-s7.json')];
const input={distance:220,height:0,wind:3,slope:0,lie:100,screenMultiplier:1,maxSpin:21};
const choice={club:'1W',shot:'tomahawk',ps:1,distance:338,spin:null};
const near=(a,b,label)=>assert.ok(Math.abs(a-b)<=1e-7*Math.max(1,Math.abs(b)),`${label}: ${a} != ${b}`);

test('K3 recovery uses the real headwind roots, preserves original error and absent HWI',()=>{
 const original=models.find(m=>m.id==='1-9-head'),before=JSON.stringify(models);
 assert.equal(calculateModel(original,{...input,angle:60}).status,'Unsupported');
 const result=evaluateClubShot(models,choice,120,input,true);
 assert.equal(result.status,'Recovered');assert.equal(result.recovery.cell,'Index!K3');
 assert.equal(result.formulaSelection.method,'recovered');assert.equal(result.model,'1-9-head');
 assert.equal(result.hwi,null);assert.equal(result.hwiCoefficient,null);
 assert.equal(result.playableSpin,null);assert.match(result.originalFailure,/Index!K3/);
 for(const angle of [120,240]){
  const mirror=evaluateClubShot(models,choice,angle,input,true);
  for(const key of ['caliper','percent','spin','pbScreen','aimScreen'])near(mirror[key],result[key],key);
 }
 // No mutation of original ASTs or models, and no concealed scalar rewrite.
 assert.equal(JSON.stringify(models),before);
 assert.equal(calculateModel(original,{...input,angle:60}).status,'Unsupported');
 assert.equal(evaluateClubShot(exactModels,choice,120,input,true).status,'Unsupported');
});

test('all independent repaired-copy reference outputs agree, with per-field errors',()=>{
 const fixture=read('./fixtures/recovery/repaired-copy-references.json');
 const maxError={};let numeric=0,invalid=0;
 for(const row of fixture.rows){
  const model=recoveredModel(models,models.find(m=>m.id===row.model));assert.ok(model);
  const r=calculateModel(model,row.input);
  const valid=Object.entries(row.expected).every(([k,v])=>k==='hwi'||Number.isFinite(v))&&row.expected.percent>=0&&row.expected.percent<=100;
  if(!valid){assert.equal(r.status,'Unsupported',row.model);invalid++;continue;}
  assert.notEqual(r.status,'Unsupported',row.model+': '+r.reason);
  for(const [key,value]of Object.entries(row.expected)){
   if(value===null){assert.equal(r[key],null);continue;}
   near(r[key],value,row.model+' '+key);numeric++;
   maxError[key]=Math.max(maxError[key]??0,Math.abs(r[key]-value));
  }
 }
 console.log(JSON.stringify({repairedCopyCases:fixture.rows.length,numeric,expectedSourceInvalid:invalid,maxError}));
});

test('unbroken original K2/K4:K6 outputs agree with the earlier unpatched workbook',()=>{
 const old=read('./fixtures/v607/recalculated-workbooks.json').rows.filter(r=>r.model==='1-9-head');
 const repaired=recoveredModel(models,models.find(m=>m.id==='1-9-head'));
 for(const row of old){
  const r=calculateModel(repaired,row.input);
  for(const key of ['pbScreen','caliper','percent','spin'])near(r[key],row.expected[key],key);
 }
});

test('working Exact results win and all six original outputs remain unchanged',()=>{
 let checks=0;
 for(const profile of profiles.filter(p=>['1W','2W','3W'].includes(p.club)&&['dunk','tomahawk','spike'].includes(p.shot)&&!p.id.startsWith('legacy'))){
  for(const angle of [60,120]){
   const model=models.find(m=>m.id===profile.id+'-'+excelWind(angle).side);
   const original=calculateModel(model,{...input,angle:excelWind(angle).angle});
   if(original.status==='Unsupported'||original.spin<0||original.spin>21)continue;
   const r=evaluateClubShot(models,profile,angle,input,true);
   assert.equal(r.status,'Unverified',profile.id);assert.equal(r.model,model.id);
   assert.equal(r.formulaSelection.method,'exact');
   for(const k of ['caliper','percent','spin','pbScreen','aimScreen','hwi'])assert.equal(r[k],original[k],profile.id+' '+k);
   checks++;
  }
 }
 assert.ok(checks>15);console.log(JSON.stringify({workingExactBranchesUnchanged:checks}));
});

test('only same-club PS2 s7 anchors fill the missing middle range; recovered anchors stay Estimated',()=>{
 for(const angle of [60,120,240,300]){
  const r=evaluateClubShot(models,{...choice,ps:2,distance:338},angle,input,true);
  assert.equal(r.status,'Estimated');assert.equal(r.spinGroup,7);assert.deepEqual(r.anchors,[328,348]);
  assert.deepEqual(r.anchorModels.map(r=>r.model),['double-toma-'+excelWind(angle).side,'9-9-'+excelWind(angle).side]);
  assert.ok(r.spin<=21&&r.spin>=0);assert.equal(r.playableSpin,null);
 }
 const r=evaluateClubShot(models,{...choice,distance:328},120,input,true);
 assert.equal(r.status,'Estimated');assert.equal(r.recoveredAnchors[0].recovery.cell,'Index!K3');
 for(const distance of [327,349])assert.equal(evaluateClubShot(models,{...choice,ps:2,distance,spin:7},120,input,true).status,'Unsupported');
});

test('Spin cap, manual integer, missing club formulas and original domain errors are never bypassed',()=>{
 for(const maxSpin of [0,3])assert.equal(evaluateClubShot(models,choice,120,{...input,maxSpin},true).status,'Unsupported');
 assert.equal(evaluateClubShot(models,choice,120,{...input,spin:5},true).status,'Unsupported');
 const capped=evaluateClubShot(models,{...choice,ps:2,distance:328,spin:30},60,input,true);
 assert.equal(capped.status,'Unsupported');assert.match(capped.reason,/Recovered.*Actual Spin.*0–21/);
 assert.equal(capped.caliper,undefined);
 for(const club of ['2W','3W'])for(const shot of ['tomahawk','spike']){
  const r=evaluateClubShot(models,{...choice,club,shot,ps:2,distance:club==='2W'?328:308},120,input,true);
  assert.equal(r.status,'Unsupported');assert.equal(r.field,'formula');
 }
 for(const [field,value]of [['height',21],['height',-81],['wind',10],['lie',70]])assert.equal(evaluateClubShot(models,choice,120,{...input,[field]:value},true).status,'Unsupported');
 // Invalid unknown dependencies are not a generic permission to patch a cell.
 const m=models.find(m=>m.id==='toma328-s30-tail');
 assert.equal(recoveredModel(models,{...m,cells:{...m.cells,'Home!AA19':['value','unexpected']}}),null);
});

test('the new same-family interpolation agrees with independent source endpoints, not a claim of interior accuracy',()=>{
 let maxError=0;
 for(const angle of [60,120])for(const [distance,id]of [[328,'double-toma'],[348,'9-9']]){
  const wind=excelWind(angle),at={...choice,ps:2,distance,spin:7};
  const evaluate=p=>calculateModel(models.find(m=>m.id===p.id+'-'+wind.side),{...input,angle:wind.angle});
  const r=parametricShot(at,input,evaluate),source=evaluate({id});assert.equal(r.status,'Estimated');
  for(const k of ['caliper','percent','spin','pbScreen','aimScreen']){
   near(r[k],source[k],k);maxError=Math.max(maxError,Math.abs(r[k]-source[k]));
  }
  const selected=evaluateClubShot(models,at,angle,input,true);
  assert.equal(selected.status,'Unverified');assert.equal(selected.formulaSelection.method,'exact');
 }
 console.log(JSON.stringify({PS2s7EndpointChecks:20,maxAbsoluteEndpointError:maxError,interiorValidation:'Unavailable: only two source anchors; always Estimated'}));
});

test('club comparison ranks Exact before Recovered before Estimated',()=>{
 const r=recommendClubs(models,{'1W':{base:320,card:8,ps1:10,ps2:20,maxSpin:21}},120,input,true);
 const rank=s=>({Unverified:0,Recovered:1,Calibrated:2,Estimated:3})[s];
 assert.ok(r.some(row=>row.result.status==='Recovered'));
 for(let i=1;i<r.length;i++)assert.ok(rank(r[i-1].result.status)<=rank(r[i].result.status));
});
