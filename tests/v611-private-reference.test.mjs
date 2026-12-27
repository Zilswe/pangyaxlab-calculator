import test from 'node:test';import assert from 'node:assert/strict';
import{createPrivateReferences,matchingReferences,PRIVATE_REFERENCE_KEY}from'../docs/wind-reader/v5/private-reference.mjs';
const fixture={environment:{club:'1W',shot:'dunk',ps:0,range:320,distance:210,height:-70,wind:5,angle:130,lie:100,slope:0,course:'Synthetic QA',hole:'test'},actual:{caliper:190,spin:10,aimDegrees:-.23,sideYards:-.84,power:null},provenance:'SYNTHETIC software fixture, not gameplay',note:'preserve metadata'};
const memory=()=>{const map=new Map([['legacy-history','KEEP'],['pangyaxlab.v5.clubSet.v1','PROFILE']]);return {map,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};};
test('private references merge/deduplicate, preserve metadata/unknowns, reload and export in game units',()=>{
 const storage=memory(),store=createPrivateReferences(storage);
 assert.equal(store.merge(fixture).added,1);assert.equal(store.merge(structuredClone(fixture)).added,0);
 const fresh=createPrivateReferences(storage);assert.equal(fresh.load().length,1);assert.equal(fresh.load()[0].note,fixture.note);assert.equal(fresh.load()[0].actual.power,null);
 assert.equal(JSON.parse(fresh.export()).references[0].units.aim,'game-degrees');
 assert.equal(matchingReferences(fresh.load(),fixture.environment).length,1);
 assert.equal(matchingReferences(fresh.load(),{...fixture.environment,wind:6}).length,0);
 assert.equal(storage.getItem('legacy-history'),'KEEP');assert.equal(storage.getItem('pangyaxlab.v5.clubSet.v1'),'PROFILE');
});
test('private invalid imports and legacy Excel-Aim schemas do not overwrite stored data',()=>{
 const storage=memory(),store=createPrivateReferences(storage);store.merge(fixture);const before=storage.getItem(PRIVATE_REFERENCE_KEY);
 assert.throws(()=>store.merge({schema:'pangyaxlab.realShotCalibration',version:1,shots:[]}));
 assert.throws(()=>store.merge({schema:'pangyaxlab.privateReferences',version:1,references:[fixture,{...fixture,actual:{spin:22}}]}));
 assert.equal(storage.getItem(PRIVATE_REFERENCE_KEY),before);
 storage.setItem(PRIVATE_REFERENCE_KEY,'broken');assert.throws(()=>store.merge(fixture));assert.equal(storage.getItem(PRIVATE_REFERENCE_KEY),'broken');
});
