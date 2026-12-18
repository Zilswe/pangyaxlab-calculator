import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {clubs,effectiveDistance,evaluateClubShot,interpolateRange,loadClubSet,recommendClubs,saveClubSet,withRelatedWoods} from './club-engine.mjs';
import {profiles} from './shot-selection.mjs';

const json = file => JSON.parse(readFileSync(new URL(file,import.meta.url)));
const models = [...json('models.json'),...json('extra-models.json')];
const reference = json('engine-references.json').filter(row=>row.name.startsWith('280-'));
const conditions={distance:224.42,height:-3.41,wind:4,slope:0,lie:100};
const choice={club:'1W',shot:'dunk',ps:0,spin:11,distance:300};

test('club settings retain independent values and only infer observed wood relations',()=>{
  const data=new Map([['pangyaxlab.v5.smartInputHistory.v1','untouched']]);
  const storage={setItem:(key,value)=>data.set(key,value),getItem:key=>data.get(key)};
  saveClubSet(storage,{'1W':{base:292,card:8,ps1:18,maxSpin:11}, '2W':{base:277}, 'PW':{base:92,maxSpin:6}});
  const saved=loadClubSet(storage);
  assert.equal(effectiveDistance(saved['1W'],0),300);
  assert.equal(effectiveDistance(saved['1W'],1),318);
  assert.equal(effectiveDistance(saved['1W'],2),null);
  const derived=withRelatedWoods(saved);
  assert.equal(derived['2W'].base,277);
  assert.equal(derived['3W'].base,260);
  assert.equal(derived['PW'].base,92);
  assert.equal(saved['3W'],undefined);
  assert.equal(data.get('pangyaxlab.v5.smartInputHistory.v1'),'untouched');
  assert.equal(withRelatedWoods({'1W':{base:358}})['2W'].base,338);
  assert.equal(withRelatedWoods({'1W':{base:270}})['3W'].relation,'Extrapolated relationship');
  assert.equal(withRelatedWoods({'1W':{base:359}})['2W'],undefined);
  assert.throws(()=>saveClubSet(storage,{'SW':{base:0}}));
});

test('exact results take precedence and estimate gates respect distance, shot and spin',()=>{
  const exact=evaluateClubShot(models,choice,80.9,conditions,true);
  assert.equal(exact.caliper,257.5);
  assert.equal(exact.model,'dunk300-s11-tail');
  assert.equal(evaluateClubShot(models,{...choice,distance:282},80.9,conditions,true).method,'extrapolation');
  const estimate=evaluateClubShot(models,{...choice,distance:282},99.1,conditions,true);
  assert.equal(estimate.status,'Estimated');
  assert.deepEqual(estimate.anchors,[280,286]);
  assert.equal(estimate.spin,10);
  assert.equal(evaluateClubShot(models,{...choice,distance:282},99.1,conditions,false).status,'Unsupported');
  for (const [club,distance,shot] of [['2W',339,'dunk'],['3W',319,'dunk'],['6I',159,'iron'],['PW',90,'normal'],['SW',70,'backspin']]) {
    assert.equal(evaluateClubShot(models,{...choice,club,distance,shot,spin:null},80.9,conditions,true).status,'Unsupported');
  }
  assert.equal(evaluateClubShot(models,{...choice,spin:30,distance:290},80.9,conditions,true).method,'extrapolation');
  assert.equal(evaluateClubShot(models,{...choice,shot:'cobra'},80.9,conditions,true).status,'Unsupported');
});

test('recommendations compare source outputs across configured clubs and filter Spin limits',()=>{
  const set=withRelatedWoods({'1W':{base:300,maxSpin:11},'PW':{base:92}});
  const rows=recommendClubs(models,set,80.9,conditions);
  for (const club of ['1W','2W','3W']) assert.ok(rows.some(row=>row.choice.club===club));
  assert.ok(rows.every(row=>row.result.percent>0&&row.result.percent<=100));
  assert.ok(rows.every(row=>row.choice.club!=='1W'||row.result.spin<=11));
  assert.ok(rows.every(row=>row.choice.club!=='PW'));
});

test('leave-one-range-out reports interior holdouts and club-specific data gaps',()=>{
  const results=[];
  for (const [id] of Object.entries(reference[0].expected)) {
    const anchors=reference.map(row=>({distance:row.input.clubDistance,result:row.expected[id]}))
      .sort((a,b)=>a.distance-b.distance);
    for (let i=0;i<anchors.length;i++) {
      const expected=anchors[i];
      const lower=anchors[i-1],upper=anchors[i+1];
      if (!lower || !upper) { results.push({id,distance:expected.distance,status:'no bracket'}); continue; }
      const result=interpolateRange(lower,upper,expected.distance);
      if (!result) { results.push({id,distance:expected.distance,status:'incompatible spin'}); continue; }
      const errors=Object.fromEntries(['caliper','percent','aimScreen','pbScreen','spin']
        .map(k=>[k,Math.abs(result[k]-expected.result[k])]));
      results.push({id,distance:expected.distance,status:errors.spin===0?'comparable':'spin mismatch',errors});
    }
  }
  const gaps=clubs.filter(club=>club!=='1W').map(club=>{
    const available=profiles.filter(p=>p.club===club && p.shot==='dunk');
    const groups=Map.groupBy(available,p=>[p.shot,p.ps,p.spin].join(':'));
    const maxAnchors=Math.max(0,...[...groups.values()].map(p=>new Set(p.map(row=>row.distance)).size));
    assert.ok(maxAnchors<3);
    return {club,maxAnchors};
  });
  const compatible=results.filter(row=>row.status==='comparable');
  assert.equal(compatible.length,4);
  assert.ok(compatible.every(row=>row.errors.caliper<0.12));
  assert.equal(results.filter(row=>row.status==='spin mismatch').length,1);
  console.log(JSON.stringify({holdouts:results,dataGaps:gaps}));
});

test('profile Card and total PS feed the same dynamic shot as direct effective range',()=>{
  const set={'2W':{base:302,card:6,ps1:12,ps2:22,maxSpin:11}};
  const input={distance:226.18,height:-2.5,wind:4,lie:98,slope:0.25,screenMultiplier:1.5};
  const directions=[75.8,104.2,255.8,284.2];
  const outputs=[];
  for(const direction of directions) {
    const range=effectiveDistance(set['2W'],1);
    assert.equal(range,320);
    const expected=evaluateClubShot(models,{club:'2W',shot:'tomahawk',ps:1,spin:7,distance:range},
      direction,input,true);
    const option=recommendClubs(models,set,direction,input,true)
      .find(row=>row.choice.shot==='tomahawk' && row.choice.ps===1);
    assert.equal(expected.method,'extrapolation');
    assert.deepEqual(option.result,expected);
    outputs.push(expected);
  }
  assert.notEqual(outputs[0].percent,outputs[1].percent);
  assert.ok(Math.abs(outputs[0].percent-outputs[3].percent)<1e-10); // paired lateral bearings, same longitudinal model
});
