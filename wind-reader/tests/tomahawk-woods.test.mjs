import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {equations} from '../v4/equations.mjs';
import {excel} from '../v4/calculator-v1.5/excel.mjs';
import {solve,tomahawkAlternatives} from '../v4/unified.mjs';

const json = path => JSON.parse(readFileSync(new URL(path,import.meta.url)));
const data = json('../v4/physics.json');
const woods = json('../v4/woods.json');
const rows = json('../../research/tomahawk-woods-226.json');
const load = name => name === 'woods' ? woods : json('../v4/calculator-v1.5/'+name+'.json');
const library = () => data;
const wind = {angle:75.8,windSide:'VF'};
const shot = {club:'1W',normal:302,shot:'toma',mode:'power',spin:null,powerBonus:10,card:8,
  distance:226.18,elevation:-2.5,wind:1};
const near = (actual,expected) => assert.ok(Math.abs(actual-expected)<1e-8,`${actual} vs ${expected}`);

test('30 extracted 2W/3W reference rows match original formulas recalculated in LibreOffice',()=>{
  assert.equal(rows.length,30);
  const graph = equations(data,{...shot,...wind,terrain:1,slope:0});
  const overrides = Object.fromEntries([shot.distance,shot.elevation,shot.wind,wind.angle,0,0,1]
    .map((v,i)=>['Calculadora!B'+(i+1),v]));
  for(const [id,expected] of rows){
    if(typeof id==='number'){
      for(const [i,value] of expected.entries()){
        const actual = graph(data.models[id].ids[i]);
        if(typeof value==='number')near(actual,value);
        else assert.equal(actual,value);
      }
      continue;
    }
    const [source,branch] = id.split(':');
    const classic = source==='classic';
    const cells = classic ? load('280-8-woods') : woods[Number(source)].cells;
    const outputs = classic ? (branch==='0' ? ['E12','E13','E14'] : ['E19','E20','E21'])
      : woods[Number(source)].outputs[0];
    const read = excel(cells,overrides);
    for(const [i,cell] of outputs.entries()){
      const get = () => read('Calculadora!'+cell);
      if(typeof expected[i]==='number')near(get(),expected[i]);
      else assert.throws(get,/INDEX/);
    }
  }
});

test('failed 1W exposes six exact wood profiles with source-backed Caliper and Spin',async()=>{
  assert.ok((await solve(load,library,shot,wind)).result.error);
  const options = await tomahawkAlternatives(load,library,shot,wind);
  assert.deepEqual(options.map(({profile:p})=>[p.club,p.normal,p.card,p.spin]),[
    ['3W',250,6,7],['3W',246,6,7],['3W',240,6,7],
    ['3W',252,0,7],['2W',246,0,7],['3W',226,0,7],
  ]);
  for(const {profile,result} of options){
    const index = data.models.findIndex(m=>m.club===profile.club && m.base===profile.normal &&
      m.shot==='toma' && m.card===profile.card && m.spin===profile.spin);
    const [, [pb,percent,caliper,spin]] = rows.find(([i])=>i===index);
    near(result.pb,pb);
    near(result.percent,percent);
    near(result.caliper,caliper);
    near(result.spin,spin);
    near(result.aim.aimDegrees,Math.atan2(Math.abs(pb)/3,shot.distance)*180/Math.PI);
  }
  assert.deepEqual(await tomahawkAlternatives(load,library,{...shot,spin:30},wind),[]);
});
