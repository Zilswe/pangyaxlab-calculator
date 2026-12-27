import test from 'node:test';import assert from 'node:assert/strict';
import {caliperConsistency,precisionRisk,integerSpinOptions} from '../docs/wind-reader/v5/precision-engine.mjs';
import {resolveHybrid} from '../docs/wind-reader/v5/hybrid-selection.mjs';
import {readFileSync} from 'node:fs';
const synthetic={status:'Unverified',spin:10.25,percent:60.1234,caliper:193,aimScreen:.5,pbScreen:2};
const input={club:'1W',shot:'dunk',ps:0,range:320,distance:210,height:-70,wind:5,angle:130,lie:100,slope:0,maxSpin:21};

test('raw values stay unchanged; Power-derived Caliper is an arithmetic diagnostic only',()=>{
 const copy=structuredClone(synthetic),c=caliperConsistency(synthetic,320);
 assert.equal(c.powerDerived,320*synthetic.percent/100);assert.equal(c.rawCaliper,193);assert.equal(c.status,'arithmetic-only');assert.deepEqual(synthetic,copy);
});
test('integer neighbors jointly solve Power and Aim and do not compare unlike Aim units',()=>{
 const rows=integerSpinOptions(input,synthetic);assert.deepEqual(rows.map(r=>r.spin),[10,11]);
 for(const row of rows){assert.equal(row.result.status,'Experimental');assert.equal(row.result.spin,row.spin);assert.ok(row.result.miss<=.02);assert.ok(Math.abs(row.result.caliper-320*row.result.percent/100)<1e-9);assert.equal(row.deltaAim,null);assert.notEqual(row.result.caliper,synthetic.caliper);}
});
test('deep fractional risk generalizes across conditions but does not label ordinary Exact invalid',()=>{
 assert.ok(precisionRisk(input,synthetic));assert.equal(precisionRisk({...input,height:0},synthetic),null);assert.equal(precisionRisk(input,{...synthetic,spin:10}),null);
 const result=resolveHybrid(input,synthetic);assert.equal(result.engine,'physics');assert.equal(result.precision.options.length,2);assert.ok([10,11].includes(result.result.spin));
 assert.equal(resolveHybrid({...input,height:0},synthetic,()=>{throw Error('keep ordinary Exact')}).engine,'excel');
});
test('private confirmed observation is held out; geometry and source rounding can be checked without fitting', {skip:!process.env.PRECISION_PRIVATE_CASE}, async()=>{
 const row=JSON.parse(readFileSync(process.env.PRECISION_PRIVATE_CASE));
 assert.equal(row.partition,'held-out-validation');assert.equal(row.calibration.length,0);
 const actual=row.actual,c=row.environment;
 assert.ok(Math.abs(c.distance*Math.tan(actual.aimDegrees*Math.PI/180)-actual.sideYards)<.002);
 const {evaluateClubShot}=await import('../docs/wind-reader/v5/club-engine.mjs');
 const models=['models','extra-models','1w-toma-s7'].flatMap(n=>JSON.parse(readFileSync(new URL('../docs/wind-reader/v5/'+n+'.json',import.meta.url))));
 const raw=evaluateClubShot(models,{club:c.club,shot:c.shot,ps:c.ps,distance:c.range,spin:null},c.angle,{...c,screenMultiplier:1},true);
 const derived=c.range*raw.percent/100;
 assert.ok(Math.abs(derived-actual.caliper)<.01);
 assert.ok(Math.abs(raw.caliper-(360-Math.floor((1-raw.percent/100)*360))*c.range/360)<1e-9);
 const choices=integerSpinOptions(c,raw);assert.deepEqual(choices.map(r=>r.spin),[Math.floor(raw.spin),Math.ceil(raw.spin)]);
 assert.ok(choices.every(r=>r.result.status==='Experimental'));
 // A passing software test deliberately does NOT assert a game hit.
 const ten=choices.find(r=>r.spin===actual.spin).result;
 const artifact={private:true,trainingSamples:0,heldOutSamples:1,raw,actual,derived,model:ten,
  modelErrors:{caliper:ten.caliper-actual.caliper,aimDegrees:ten.aimDegrees-actual.aimDegrees,aimYards:ten.aimYards-actual.sideYards},
  gameAccuracyImprovement:false};
 const {writeFileSync,chmodSync}=await import('node:fs');const p='/workspace/private-calibration/v611-validation.json';writeFileSync(p,JSON.stringify(artifact,null,2));chmodSync(p,0o600);
});
