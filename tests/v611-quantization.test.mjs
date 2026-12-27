import test from 'node:test';import assert from 'node:assert/strict';import{readFileSync}from'node:fs';
import{sourceQuantization,sourceIntegerPhase,relaxedSpinCaliper}from'../docs/wind-reader/v5/source-quantization.mjs';
import{integerSpinOptions}from'../docs/wind-reader/v5/precision-engine.mjs';
import{calculateModel}from'../docs/wind-reader/v5/model-engine.mjs';
import{profiles,excelWind}from'../docs/wind-reader/v5/shot-selection.mjs';
const models=['models','extra-models','1w-toma-s7'].flatMap(n=>JSON.parse(readFileSync(new URL('../docs/wind-reader/v5/'+n+'.json',import.meta.url))));
const condition={distance:210,height:-70,wind:4,angle:137.3,slope:0,lie:100,screenMultiplier:1,maxSpin:21};

test('quantization and Spin phase are independently traced from each native branch',()=>{
 let verified=0,unsupported=0;
 for(const p of profiles){
  for(const angle of [60,120]){
   const m=models.find(m=>m.id===p.id+'-'+excelWind(angle).side);if(!m)continue;
   const input={...condition,angle,range:p.distance};
   const raw=calculateModel(m,{...input,angle:excelWind(angle).angle});
   const before=JSON.stringify(m);
   const trace=sourceQuantization(m,input,raw);
   assert.equal(JSON.stringify(m),before);
   if(trace.status==='Unsupported'){unsupported++;assert.ok(trace.reason);continue;}
   verified++;assert.ok(Math.abs(trace.rawCaliper-raw.caliper)<1e-8);assert.ok(Math.abs(trace.continuousCaliper-trace.range*raw.percent/100)<1e-8);
   if(trace.spinPhaseStatus==='Source equation verified')assert.ok(Math.abs(trace.spinResidual)<1e-8);
  }
 }
 assert.ok(verified>20);assert.ok(unsupported>0);console.log(JSON.stringify({verifiedQuantizationBranches:verified,explicitUnsupportedBranches:unsupported}));
});

test('integer phase root is not labeled as a landing solution; unsupported patterns stay unsupported',()=>{
 const trace={spinPhaseStatus:'Source equation verified',baseSpin:11,gain:2,dialTick:209,range:320,power:57.8,rawCaliper:209*320/360};
 const result=sourceIntegerPhase(trace,10);assert.equal(result.status,'Source phase only');assert.equal(result.landingVerified,false);assert.ok(Math.abs(result.spinResidual)<1e-8);assert.notEqual(result.deltaPower,0);
 assert.equal(sourceIntegerPhase(trace,9).status,'Unsupported');assert.equal(sourceIntegerPhase(trace,22).status,'Unsupported');
 const fake={status:'compiled',roots:{caliper:'A1'},cells:{'Index!A1':['value',100]}};
 assert.equal(sourceQuantization(fake,condition,{status:'Unsupported'}).status,'Unsupported');
});

test('integer model deltas use a common reference Spin and geometric Aim unit',()=>{
 const raw={status:'Unverified',percent:60.1234,caliper:193,spin:10.25,aimScreen:0.3};
 const options=integerSpinOptions({...condition,club:'1W',shot:'dunk',ps:0,range:320},raw);
 assert.deepEqual(options.map(r=>r.spin),[10,11]);
 const reference=options.find(r=>r.spin===10);
 for(const option of options){assert.equal(option.referenceSpin,10);assert.equal(option.deltaAim,null);assert.ok(Math.abs(option.deltaAimModel-(option.result.aimDegrees-reference.result.aimDegrees))<1e-12);assert.match(option.reliability,/unverified/);}
});

test('private successful control keeps phase-only alternatives separate from actual landing evidence', {skip:!process.env.PRECISION_PRIVATE_CASE}, async()=>{
 const row=JSON.parse(readFileSync(process.env.PRECISION_PRIVATE_CASE));const c=row.environment;
 const {evaluateClubShot}=await import('../docs/wind-reader/v5/club-engine.mjs');
 const raw=evaluateClubShot(models,{club:c.club,shot:c.shot,ps:c.ps,distance:c.range,spin:null},c.angle,{...c,screenMultiplier:1},true);
 const trace=sourceQuantization(models.find(m=>m.id===raw.model),c,raw);
 assert.equal(trace.spinPhaseStatus,'Source equation verified');assert.ok(Math.abs(trace.quantizationResidual)<1e-8);
 const actualSpinPhase=sourceIntegerPhase(trace,row.actual.spin);assert.equal(actualSpinPhase.status,'Source phase only');assert.equal(actualSpinPhase.landingVerified,false);assert.notEqual(actualSpinPhase.deltaPower,0);
 assert.ok(Math.abs(actualSpinPhase.continuousCaliper-row.actual.caliper)>.1);
});


test('source dial relaxation and phase inversion have different control meanings',()=>{
 const trace={spinPhaseStatus:'Source equation verified',baseSpin:11,gain:2,dialTick:209,range:320,power:57.8,rawCaliper:209*320/360,continuousCaliper:320*57.8/100,tickYards:320/360};
 const inverse=sourceIntegerPhase(trace,10),relaxed=relaxedSpinCaliper(trace,10);
 assert.equal(relaxed.status,'Estimated');assert.equal(relaxed.landingVerified,false);assert.equal(relaxed.aim,null);assert.equal(relaxed.aimStatus,'Unsupported');
 assert.ok(Math.abs(inverse.deltaPower+relaxed.deltaControlPowerFromRaw)<1e-9);
 assert.ok(relaxed.caliper<trace.rawCaliper);assert.ok(inverse.power>trace.power);
 assert.equal(relaxedSpinCaliper(trace,9).status,'Unsupported');
});
