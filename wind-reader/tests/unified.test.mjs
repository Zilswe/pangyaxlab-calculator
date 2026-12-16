import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {equations} from '../v4/equations.mjs';
import {solve,woodKnot} from '../v4/unified.mjs';
const json=k=>JSON.parse(readFileSync(new URL(k+'.json',import.meta.url)));
const data=json('../v4/physics'),woods=json('../v4/woods');
const base={normal:292,club:'1W',shot:'toma',mode:'power',card:8,powerBonus:10,wind:4,distance:281,elevation:-1.33,spin:null};
const run=async patch=>(await solve(k=>k==='woods'?woods:json('../../manual-v1/'+k),()=>data,
  {...base,...patch},{angle:23.5,windSide:'VB'})).result;
for(const name of ['replay','variable','caches'])test('Excel cells '+name,()=>{
  let count=0;
  for(const row of json('../../research/'+name)){
    const [i,params,expected]=name==='caches'?expand(row):row;
    const read=equations(data,params);
    expected.forEach((v,j)=>{
      if(!Number.isFinite(v))return;
      assert.ok(Math.abs(read(data.models[i].ids[j])-v)<=1e-7,JSON.stringify([i,params,j,v]));
      count++;
    });
  }
  assert.ok(count>0);
  function expand([i,[distance,elevation,wind,angle,slope,terrain],normal,v]){
    return [i,{normal,distance,elevation,wind,angle,slope,terrain},v];
  }
});
test('both sides of the additional wood tables',()=>{
  for(const [i,answers,[distance,elevation,wind,angle]] of json('../../research/woods-cache')){
    const m=woods[i];
    answers.forEach((row,j)=>{
      const actual=woodKnot(m,{distance,elevation,wind,angle,windSide:j?'VB':'VF',spin:null,power:m.shot==='dunk'?m.normal:m.power});
      row.forEach((v,k)=>assert.ok(Number.isFinite(v)&&Math.abs(v-actual[['pb','percent','caliper','spin'][k]])<=1e-7));
    });
  }
});
test('same shot changes with range and cannot extrapolate',async()=>{
  assert.equal((await run({})).caliper,282.4);
  assert.equal((await run({normal:293})).caliper.toFixed(2),'282.52');
  assert.equal((await run({shot:'spike'})).caliper,270.4);
  for(const patch of [{normal:400},{spin:31},{powerBonus:14},{mode:'normal'}])assert.ok((await run(patch)).error);
});
test('3W 252y requires explicit high spin and Beam has its own range',async()=>{
  const w={club:'3W',shot:'dunk',mode:'normal',normal:252,distance:197.8};
  assert.ok((await run(w)).error);
  assert.equal((await run({...w,spin:20})).caliper,224);
  const iron={club:'6I',shot:'beam',mode:'normal',normal:150,distance:35};
  assert.equal((await run(iron)).caliper.toFixed(2),'38.33');
  for(const patch of [{normal:151},{distance:61},{shot:'dunk'}])assert.ok((await run({...iron,...patch})).error);
});
