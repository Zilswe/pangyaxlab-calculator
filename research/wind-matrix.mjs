import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {equations,evaluate} from '../wind-reader/v4/equations.mjs';
import {solve} from '../wind-reader/v4/unified.mjs';
import {manualWind} from '../wind-reader/v4/integration.mjs';
import {estimateAim} from '../wind-reader/v4/calculator-v1.5/estimated-aim.mjs';

const read = name => JSON.parse(readFileSync(new URL(name,import.meta.url)));
const data = read('../wind-reader/v4/physics.json');
const refs = read('wind-matrix-reference.json');
const buckets = {};
const delta = ['PB','Power','Caliper','Spin'];
const group = wind => wind>=6 ? 'strong' : 'light';
for (const [i,dial,inputs,expected] of refs) {
  const model = data.models[i];
  const wind = manualWind(dial);
  const get = equations(data,inputs);
  const offset = wind.windSide==='VB' ? expected.length : 0;
  for (const [j,value] of expected.entries()) {
    if (value==null) continue;
    const stats = (buckets[group(inputs.wind)] ??= {})[delta[j]] ??= {n:0,errors:0,max:0,sum:0};
    let actual;
    try { actual=get(model.ids[offset+j]); }
    catch (error) {
      if (!(error instanceof RangeError)) throw error;
      actual='#ERROR';
    }
    if (typeof value!=='number') {
      assert.ok(typeof actual==='string' && actual.startsWith('#'), JSON.stringify({i,dial,j,value,actual}));
      stats.errors++;
      continue;
    }
    assert.ok(Number.isFinite(actual) && Math.abs(actual-value)<=1e-7,JSON.stringify({i,dial,j,value,actual}));
    const err = Math.abs(actual-value);
    stats.n++;
    stats.max=Math.max(stats.max,err);
    stats.sum+=err;
  }
}
for (const band of Object.values(buckets)) for (const m of Object.values(band)) m.mae=m.n ? m.sum/m.n : null;

const counts = {strong:{valid:0,rejected:0},light:{valid:0,rejected:0}};
const byModel = [];
for (let dial=0;dial<=360;dial+=5) {
  const {angle,windSide,crosswind} = manualWind(dial);
  const cosine = Math.cos(dial*Math.PI/180);
  assert.equal(windSide,cosine < -1e-12 ? 'VB':'VF');
  assert.equal(crosswind,dial===90 || dial===270);
  assert.ok(Math.abs(angle-Math.acos(Math.min(1,Math.abs(cosine)))*180/Math.PI)<1e-7);
}

for (const model of data.models) {
  const iron = model.club==='6I';
  const normals = model.base ? [model.base] : iron ? Array.from({length:9},(_,i)=>140+i*2)
    : Array.from({length:47},(_,i)=>230+i);
  const record = {club:model.club,shot:model.shot,spin:model.spin,source:model.source,normal:model.base,valid:0,rejected:0};
  for (const normal of normals) for (let speed=0;speed<=9;speed++) for (let dial=0;dial<=360;dial+=5) {
    const power = normal+(['toma','spike','dunkPower'].includes(model.shot) ? 10+(model.card??0):0);
    const index = dial/5+speed*11;
    const distance = iron ? [4.99,5,15,35,51,60,60.01][index%7]
      : Math.round(power*[.4,.6,.8,.9,1,1.02][index%6]*100)/100;
    const params = {normal,distance,elevation:index%31-15,wind:speed,...manualWind(dial)};
    let result;
    try {
      if (iron && (distance<5 || distance>60)) throw new RangeError('Beam pin');
      result=evaluate(data,model,params);
      if (result.caliper>power+1e-5) throw new RangeError('gauge');
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      record.rejected++;
      counts[group(speed)].rejected++;
      continue;
    }
    const aim = estimateAim(result.pb,params);
    assert.ok(Number.isFinite(aim.aimDegrees));
    assert.ok(Math.abs(aim.lateralYards-params.distance*Math.tan(aim.aimDegrees*Math.PI/180))<1e-8);
    record.valid++;
    counts[group(speed)].valid++;
  }
  byModel.push(record);
}
const runtimeCases = [
  ['1W','dunk',280,8],['1W','dunk',286,6],
  ['1W','toma',280,8],['1W','toma',302,8],
  ['2W','dunk',260,8],['2W','dunk',266,6],['2W','dunk',282,8],
  ['2W','toma',260,8],['2W','toma',266,6],['2W','toma',282,8],
  ['3W','dunk',240,8],['3W','dunk',246,6],['3W','dunk',262,8],
  ['3W','toma',240,8],['3W','toma',246,6],['3W','toma',262,8],
];
const cache = new Map();
const load = name => {
  if (!cache.has(name)) cache.set(name,read(name==='woods' ? '../wind-reader/v4/woods.json'
    : name.endsWith('-3w') ? '../manual-v1/'+name+'.json' : '../wind-reader/v4/calculator-v1.5/'+name+'.json'));
  return cache.get(name);
};
const runtime = [];
for (const [club,shot,normal,card] of runtimeCases) {
  const result = {club,shot,normal,card,light:{valid:0,rejected:0},strong:{valid:0,rejected:0}};
  const mode = shot==='toma'?'power':'normal';
  const power = mode==='power'?normal+10+card:normal;
  for (let wind=0;wind<=9;wind++) for (let dial=0;dial<=360;dial+=5) {
    const index = dial/5+wind*11;
    const distance = Math.round(power*[.4,.6,.8,.9,1,1.02][index%6]*100)/100;
    const {result:answer} = await solve(load,()=>data,{club,shot,normal,card,mode,spin:null,powerBonus:10,
      distance,elevation:index%31-15,wind},manualWind(dial));
    if (answer.error) result[group(wind)].rejected++;
    else {
      assert.ok(Number.isFinite(answer.caliper) && Number.isFinite(answer.percent) && Number.isFinite(answer.pb));
      result[group(wind)].valid++;
    }
  }
  runtime.push(result);
}

const report = {replays:refs.length,parity:buckets,sweep:counts,byModel,runtime};
writeFileSync(new URL('wind-matrix-report.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({replays:report.replays,parity:buckets,sweep:counts},null,2));
