import test from 'node:test';
import assert from 'node:assert/strict';
import {effectiveDistance,withRelatedWoods,saveClubSet,loadClubSet} from '../docs/wind-reader/v5/club-engine.mjs';
test('Card applies to PS only, without changing stored profiles',()=>{
 const set=Object.fromEntries([['1W',300],['2W',280],['3W',260]].map(([club,base])=>[club,{base,card:8,ps1:10,ps2:20}]));
 const storage={value:null,getItem(){return this.value},setItem(key,value){this.value=value}};
 saveClubSet(storage,set);
 const before=storage.value;
 for(const [club,base] of [['1W',300],['2W',280],['3W',260]]) assert.deepEqual([0,1,2].map(ps=>effectiveDistance(loadClubSet(storage)[club],ps)),[base,base+18,base+28]);
 assert.equal(storage.value,before);
 const inferred=withRelatedWoods({'1W':set['1W'],'2W':{card:8},'3W':{card:8}});
 assert.equal(inferred['2W'].base,280);assert.equal(inferred['3W'].base,260);
});
