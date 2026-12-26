import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {normalizeRealShot,aimWithRealShots,realShotEligibility} from '../docs/wind-reader/v5/aim-calibration.mjs';
import {createRealShotStore,REAL_SHOT_KEY} from '../docs/wind-reader/v5/real-shot-store.mjs';

// Synthetic software state, NOT a real shot, dataset or game-accuracy evidence.
const context={club:'1W',shot:'dunk',ps:0,normalRange:320,effectiveRange:320,course:'Synthetic QA',hole:'test',distance:200,height:-2,wind:2,angle:45,lie:100,slope:0,screenMultiplier:1,spinRequest:null};
const baseline={status:'Unverified',model:'synthetic-model',spinGroup:11,caliper:250,percent:80,spin:11,pbScreen:1,aimScreen:0.08,hwi:100};
const fixture=(extra={})=>normalizeRealShot({id:'qa-only',context,calculated:{...baseline,precision:'full'},actual:{aim:.12,totalSideYards:.9},result:'holed',confirmed:true,provenance:'SYNTHETIC SOFTWARE TEST, NOT REAL GAMEPLAY',...extra});
const memory=()=>{const map=new Map([['legacy-history','unchanged'],['pangyaxlab.v5.clubSet.v1','legacy-profile']]);return {map,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};};

test('calibration defaults OFF, preserves original result, and reported yards are TOTAL not an addition',()=>{
 const row=fixture(),copy=structuredClone(baseline);
 const off=aimWithRealShots(baseline,context,[row]);assert.equal(off.final,baseline.aimScreen);assert.equal(off.correction,0);assert.equal(off.yardsStatus,'Estimated');
 const on=aimWithRealShots(baseline,context,[row],true);
 assert.equal(on.final,.12);assert.equal(on.correction,.12-.08);assert.equal(on.yards,.9);assert.equal(on.yardsStatus,'reported-total');assert.equal(on.direction,null);
 assert.deepEqual(baseline,copy);assert.match(on.warnings.join(' '),/Actual Spin/);assert.match(on.warnings.join(' '),/Ball Tilt/);
});

test('single-context correction never spreads to different conditions, scale or source spin',()=>{
 const row=fixture();
 for(const [key,value]of Object.entries({club:'2W',shot:'tomahawk',ps:1,normalRange:300,effectiveRange:338,course:'Another',hole:'other',distance:200.01,height:-2.01,wind:1,angle:45.1,lie:98,slope:.1,screenMultiplier:1.5,spinRequest:10})){
  const r=aimWithRealShots(baseline,{...context,[key]:value},[row],true);assert.equal(r.final,baseline.aimScreen,key);assert.equal(r.status,'insufficient',key);
 }
 assert.equal(aimWithRealShots({...baseline,spin:10},context,[row],true).status,'insufficient');
 assert.equal(aimWithRealShots({...baseline,status:'Unsupported'},context,[row],true).final,null);
});

test('unconfirmed/missing observations cannot tune; Slope zero is not confirmed Ball Tilt zero',()=>{
 assert.ok(realShotEligibility(fixture({confirmed:false})).length);
 assert.ok(realShotEligibility(fixture({actual:{aim:null}})).length);
 assert.ok(realShotEligibility(fixture({actual:{aim:.12,spin:22}})).length);
 const r=aimWithRealShots(baseline,{...context,ballTiltReading:.2,ballTiltConfirmed:true},[fixture()],true);assert.equal(r.status,'insufficient');assert.match(r.reasons.join(' '),/Ball Tilt/);
 assert.equal(aimWithRealShots(baseline,{...context,ballTiltReading:.2,ballTiltConfirmed:false},[fixture()],true).status,'experimental');
 const known=fixture({actual:{aim:.12,totalSideYards:.9,ballTilt:0,ballTiltConfirmed:true}});
 assert.equal(aimWithRealShots(baseline,{...context,ballTiltReading:0,ballTiltConfirmed:false},[known],true).status,'insufficient');
});

test('geometric yards are explicitly hypothetical, never a learned universal multiplier',()=>{
 const r=aimWithRealShots(baseline,{...context,distance:300},[fixture()],true);
 assert.equal(r.yardsStatus,'Estimated');assert.ok(Math.abs(r.yards-300*Math.tan(.08*Math.PI/180))<1e-12);
 assert.match(r.yardsAssumption,/สมมติ/);assert.match(r.yardsAssumption,/ยังไม่ยืนยัน/);
});

test('conflicting targets revert to baseline, rather than averaging successful observations',()=>{
 const r=aimWithRealShots(baseline,context,[fixture(),fixture({id:'other',actual:{aim:.13,totalSideYards:.9}})],true);
 assert.equal(r.status,'conflict');assert.equal(r.final,.08);
});

test('new storage merges, deduplicates and preserves old records, IDs and legacy keys across reload',()=>{
 const m=memory(),store=createRealShotStore(m);assert.equal(store.enabled(),false);
 assert.equal(store.save(fixture()).added,1);assert.equal(store.save(fixture({id:'duplicate',note:'not another shot'})).duplicate,1);
 const exported=store.export();assert.equal(createRealShotStore(m).load().length,1);
 assert.equal(store.merge(exported).duplicate,1);
 store.save(fixture({context:{...context,distance:201}}));assert.deepEqual(store.load().map(r=>r.id),['qa-only','qa-only-import-1']);
 store.setEnabled(true);assert.equal(createRealShotStore(m).enabled(),true);store.setEnabled(false);
 assert.equal(m.getItem('legacy-history'),'unchanged');assert.equal(m.getItem('pangyaxlab.v5.clubSet.v1'),'legacy-profile');
});

test('bad imports and corrupted storage never overwrite existing history or fabricate zero',()=>{
 const m=memory(),store=createRealShotStore(m);store.save(fixture());const before=m.getItem(REAL_SHOT_KEY);
 assert.throws(()=>store.merge({version:1,shots:[fixture(),{...fixture(),context:{...context,wind:'bad'}}]}));assert.equal(m.getItem(REAL_SHOT_KEY),before);
 assert.throws(()=>store.merge({schema:'another-history',version:1,shots:[fixture()]}));assert.equal(m.getItem(REAL_SHOT_KEY),before);
 assert.throws(()=>normalizeRealShot({...fixture(),actual:{aim:false}}));
 m.setItem(REAL_SHOT_KEY,'{broken');assert.throws(()=>store.save(fixture()));assert.equal(store.rawExport(),'{broken');
});

test('private user-supplied calibration case reproduces reported Excel and successful TOTAL-yard target',{
 skip:!process.env.REAL_CALIBRATION_CASE
},async()=>{
 const row=normalizeRealShot(JSON.parse(fs.readFileSync(process.env.REAL_CALIBRATION_CASE)).shots[0]);
 const {evaluateClubShot}=await import('../docs/wind-reader/v5/club-engine.mjs');
 const models=['models','extra-models','1w-toma-s7'].flatMap(n=>JSON.parse(fs.readFileSync(new URL('../docs/wind-reader/v5/'+n+'.json',import.meta.url))));
 const c=row.context,r=evaluateClubShot(models,{club:c.club,shot:c.shot,ps:c.ps,spin:null,distance:c.effectiveRange},c.angle,{distance:c.distance,height:c.height,wind:c.wind,slope:c.slope,lie:c.lie,screenMultiplier:c.screenMultiplier,maxSpin:21},true);
 for(const k of ['caliper','percent','spin','pbScreen','aimScreen','hwi'])assert.equal(r[k].toFixed(k==='caliper'||k==='percent'?2:3),row.calculated[k].toFixed(k==='caliper'||k==='percent'?2:3));
 const tuned=aimWithRealShots(r,c,[row],true),off=aimWithRealShots(r,c,[row],false);
 assert.equal(tuned.final,row.actual.aim);assert.equal(tuned.yards,row.actual.totalSideYards);
 assert.equal(tuned.correction.toFixed(3),row.reportedCorrection.toFixed(3));assert.equal(off.final,r.aimScreen);
 for(const [k,v]of [['distance',c.distance+.01],['wind',c.wind+1],['angle',c.angle+.1]])assert.equal(aimWithRealShots(r,{...c,[k]:v},[row],true).final,r.aimScreen);
});
