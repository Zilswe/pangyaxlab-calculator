import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {knownShotIssue} from '../docs/wind-reader/v5/known-shot-issues.mjs';
import {preferExcel,resolveHybrid,precisionPhysics} from '../docs/wind-reader/v5/hybrid-selection.mjs';
import {evaluateClubShot} from '../docs/wind-reader/v5/club-engine.mjs';
const models=['models','extra-models','1w-toma-s7'].flatMap(n=>JSON.parse(readFileSync(new URL('../docs/wind-reader/v5/'+n+'.json',import.meta.url))));
const base={shot:'dunk',ps:0,distance:225.48,height:-79.53,wind:3,angle:137.3,lie:100,slope:0,screenMultiplier:1,maxSpin:21};

test('reported Chronicle misses remain advisory until explicit experimental comparison',()=>{
 for(const [club,range]of [['1W',320],['2W',300],['3W',280]]){
  const input={...base,club,range};
  const excel=evaluateClubShot(models,{club,shot:'dunk',ps:0,distance:range,spin:null},input.angle,input,true);
  const copy=structuredClone(excel);
  assert.notEqual(excel.status,'Unsupported');assert.equal(preferExcel(excel,input),true);
  const selected=resolveHybrid(input,excel);
  assert.equal(selected.engine,'excel');assert.deepEqual(selected.result,excel);
  const explicit=precisionPhysics(input,excel);assert.equal(explicit.status,'Experimental');
  assert.match(selected.reason,/ผู้ใช้รายงาน/);assert.match(selected.reason,/กดเลือกเอง/);
  assert.equal(selected.advisory.locationConfirmed,false);
  assert.ok(Number.isInteger(explicit.spin) && explicit.spin<=21);
  assert.ok(explicit.miss<=0.02);assert.ok(Number.isFinite(explicit.aimYards));
  assert.deepEqual(excel,copy);
  console.log(JSON.stringify({club,range,selection:selected.engine,experimentalComparisonAvailable:explicit.status==='Experimental'}));
 }
});

test('known-case advisory does not generalize or silently return the known problematic Excel result',()=>{
 const input={...base,club:'1W',range:320};
 for(const [key,value]of Object.entries({distance:225.49,height:-79.52,wind:4,angle:137.4,range:321,shot:'tomahawk',ps:1,spin:10,lie:98,slope:1,physicsSlope:1,course:'Blue Lagoon',hole:'3'})){
  assert.equal(knownShotIssue({...input,[key]:value}),null,key);
 }
 assert.equal(knownShotIssue({...input,club:'2W'}),null);
 assert.equal(knownShotIssue({...input,course:'Chronicle 1 Chaos',hole:'2'}).locationConfirmed,true);
 const excel={status:'Unverified',caliper:200,percent:62,spin:10.9,pbScreen:8,aimScreen:.6};
 const fail=resolveHybrid(input,excel,()=>({status:'No solution',reason:'bounded search'}));
 assert.equal(fail.engine,'excel');assert.strictEqual(fail.result,excel);
 const ordinary=resolveHybrid({...input,distance:225.49,height:0},excel,()=>{throw Error('do not replace ordinary Exact')});
 assert.equal(ordinary.engine,'excel');assert.strictEqual(ordinary.result,excel);
});
