import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {resolveHybrid} from '../docs/wind-reader/v5/hybrid-selection.mjs';
import {evaluateClubShot,effectiveDistance} from '../docs/wind-reader/v5/club-engine.mjs';
import {profiles,excelWind} from '../docs/wind-reader/v5/shot-selection.mjs';
import {calculateModel} from '../docs/wind-reader/v5/model-engine.mjs';
import {advancedInput,solveAdvanced} from '../docs/wind-reader/v5/advanced-solver.mjs';
import {simulateAdvanced} from '../docs/wind-reader/v5/advanced-flight.mjs';

const models=['models','extra-models','1w-toma-s7'].flatMap(n=>JSON.parse(readFileSync(new URL('../docs/wind-reader/v5/'+n+'.json',import.meta.url))));
const env={distance:220,height:0,wind:3,slope:0,lie:100,screenMultiplier:1,maxSpin:21};

test('Hybrid preserves all 32 working Exact branches byte-for-byte and does not invoke Physics',()=>{
 let checks=0;
 for(const profile of profiles.filter(p=>['1W','2W','3W'].includes(p.club)&&['dunk','tomahawk','spike'].includes(p.shot)&&!p.id.startsWith('legacy'))){
  for(const angle of [60,120]){
   const model=models.find(m=>m.id===profile.id+'-'+excelWind(angle).side);
   const original=calculateModel(model,{...env,angle:excelWind(angle).angle});
   if(original.status==='Unsupported'||original.spin<0||original.spin>21)continue;
   const excel=evaluateClubShot(models,profile,angle,env,true),copy=structuredClone(excel);
   const selected=resolveHybrid({...env,club:profile.club,shot:profile.shot,ps:profile.ps,range:profile.distance,angle},excel,()=>{throw Error('Physics must not replace valid Exact')});
   assert.equal(selected.engine,'excel');assert.strictEqual(selected.result,excel);assert.deepEqual(excel,copy);
   for(const k of ['caliper','percent','spin','aimScreen','pbScreen','hwi'])assert.equal(selected.result[k],original[k]);
   checks++;
  }
 }
 assert.equal(checks,32);console.log(JSON.stringify({hybridProtectedExactBranches:checks}));
});

test('Hybrid selection preserves Recovered, labels Physics and Estimated, and reports complete failure',()=>{
 const raw={status:'Recovered',caliper:250,percent:80,spin:10.311,aimScreen:0.1,pbScreen:1,hwi:null};
 assert.equal(resolveHybrid(env,raw,()=>{throw Error('unexpected')}).engine,'excel');
 const simulated={status:'Experimental',miss:0.001,spin:10,caliper:251,percent:81,aimDegrees:-1,aimYards:-3};
 const estimated={...raw,status:'Estimated'};
 const selected=resolveHybrid(env,estimated,()=>simulated);
 assert.equal(selected.engine,'physics');assert.strictEqual(selected.result,simulated);
 const fail={status:'No solution',reason:'bounded search exhausted'};
 const fallback=resolveHybrid(env,estimated,()=>fail);
 assert.equal(fallback.engine,'excel');assert.equal(fallback.status,'Estimated');assert.strictEqual(fallback.result,estimated);
 const missing=resolveHybrid(env,{status:'Unsupported',reason:'missing formula'},()=>fail);
 assert.equal(missing.engine,null);assert.equal(missing.status,'Unsupported');assert.match(missing.excelReason,/missing/);assert.match(missing.physicsReason,/bounded/);
 assert.equal(resolveHybrid({...env,maxSpin:9},raw,()=>fail).engine,null);
 assert.equal(resolveHybrid({...env,spin:10},raw,()=>simulated).engine,'physics');
});

test('Card +8 enters only PS1/PS2, native PS factories are not doubled',()=>{
 for(const [club,base]of [['1W',320],['2W',300],['3W',280]]){
  const profile={base,card:8,ps1:10,ps2:20,maxSpin:21};
  assert.deepEqual([0,1,2].map(ps=>effectiveDistance(profile,ps)),[base,base+18,base+28]);
  assert.equal(effectiveDistance({...profile,card:0},0),base);
  assert.equal(effectiveDistance({...profile,card:8},0),base);
 }
});

test('PS flight and spin agree with independently composed original equipment fields', {skip:!process.env.PANGYA_REFERENCE_JS},()=>{
 const original=vm.runInNewContext(readFileSync(process.env.PANGYA_REFERENCE_JS,'utf8')+`
 (i,power,aim)=>{
  const c=new Club();c.init(CLUB_INFO['_'+i.club]);const b=new Ball();
  b.slope=new Vector3D(0,1,0);const w=new Wind();w.wind=3;w.degree=222.7;
  const q=new QuadTree();const regular=i.base-c.power_base;
  const extras={auxpart:regular,mascot:0,card:0,ps_card:8,total:ps=>regular+(ps===0?0:8)};
  q.initShot(b,c,w,{position:new Vector3D(0,0,0),distance:225.48,percentShot:power,ground:100,
   mira_rad:aim,slope_mira_rad:0,shot:SHOT_TYPE[i.shot.toUpperCase()],ps:i.ps,spin:i.spin/30,curva:0,power:{pwr:15,options:extras}});
  const rotation=b.rotation_spin,plane=-79.53*1.094*3.2;
  for(let n=0;n<3000;n++){const old=b.position.clone();q.ballProcess(0.02);const p=b.position;
   if(p.y<old.y&&old.y>=plane&&p.y<=plane){const t=(plane-old.y)/(p.y-old.y);return {rotation,x:old.x+(p.x-old.x)*t,z:old.z+(p.z-old.z)*t};}}
  return null;
 }`);
 for(const [club,base]of [['1W',320],['2W',300],['3W',280]])for(const shot of ['dunk','tomahawk','spike'])for(const ps of [0,1,2]){
  const profile={base,card:8,ps1:10,ps2:20};
  const input={club,shot,ps,range:effectiveDistance(profile,ps),distance:225.48,height:-79.53,wind:3,angle:137.3,lie:100,slope:0,spin:10};
  const expected=original({club,base,shot,ps,spin:10},0.73,0.012);
  const actual=simulateAdvanced({...advancedInput(input),spin:10},0.73,0.012);
  assert.ok(expected&&actual);
  assert.ok(Math.abs(actual.x-expected.x)/3.2<1e-8);
  assert.ok(Math.abs(actual.z-expected.z)/3.2<1e-8);
  const rotation=(1.5+((base-({ '1W':230,'2W':210,'3W':190}[club]))+(ps?8:0))/340)*0.73**2;
  assert.ok(Math.abs(expected.rotation-rotation)<1e-12);
 }
});

test('coupled numerical fallback recovers a short strong-wind model shot without changing equations',()=>{
 const input={...env,club:'1W',shot:'dunk',ps:0,range:320,distance:10,height:-80,wind:9,angle:5,spin:0};
 const r=solveAdvanced(input);
 assert.equal(r.status,'Experimental');assert.equal(r.numericalRecovery,'coupled-power-yaw');assert.ok(r.miss<=0.02);
 const actual=simulateAdvanced({...advancedInput(input),spin:r.spin},r.power,r.aim);
 assert.ok(Math.hypot(actual.x/3.2,actual.z/3.2-input.distance)<=0.02);
});
