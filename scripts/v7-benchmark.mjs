import {performance} from 'node:perf_hooks';
import {advancedInput} from '../docs/wind-reader/v5/advanced-solver.mjs';
import {findShot} from '../docs/research/v7/solver.mjs';

const cases=[];
for (const [club,range] of [['1W',320],['2W',300],['3W',280]])
  for (const [shot,ps] of [['dunk',0],['tomahawk',1],['spike',2]])
    for (const height of [-80,-35,0,20])
      for (const angle of [0,41,90,131,180,270,309,359]) {
        const spin=angle%2===0?10:5;
        const flight=advancedInput({club,range:range+[0,18,28][ps],shot,ps,distance:range*.7,height,
          angle,wind:angle%2===0?6:3,lie:height===-35?85:100,slope:0,physicsSlope:0});
        const seed=findShot(flight,spin,null,{fast:false}).solution;
        cases.push({flight:{...flight,slope:angle%2===0?1:-1},spin,seed});
      }

const metrics=()=>({times:[],evaluations:0,solved:0,worst:0});
const legacy=metrics(), candidate=metrics();
let lost=0, gained=0, degraded=0, maxPowerDelta=0, maxAimDelta=0;
for (const [index,{flight,spin,seed}] of cases.entries()) {
  const measure=(bucket,fast)=>{
    const start=performance.now();
    const result=findShot(flight,spin,seed,{fast});
    bucket.times.push(performance.now()-start);
    bucket.evaluations+=result.evaluations;
    if (result.solution) {
      bucket.solved++;
      bucket.worst=Math.max(bucket.worst,result.solution.miss);
    }
    return result.solution;
  };
  let a,b;
  if (index%2===0) {a=measure(legacy,false);b=measure(candidate,true);}
  else {b=measure(candidate,true);a=measure(legacy,false);}
  if (a && !b) lost++;
  if (!a && b) gained++;
  if (a && b) {
    if (a.miss<=0.005 && b.miss>0.005) degraded++;
    maxPowerDelta=Math.max(maxPowerDelta,Math.abs(a.power-b.power)*100);
    const delta=Math.atan2(Math.sin(a.aim-b.aim),Math.cos(a.aim-b.aim));
    maxAimDelta=Math.max(maxAimDelta,Math.abs(delta)*180/Math.PI);
  }
}

const summarize=({times,...row})=>{
  times.sort((a,b)=>a-b);
  return {...row,medianMs:times[Math.floor(times.length/2)],p95Ms:times[Math.ceil(.95*times.length)-1]};
};
console.log(JSON.stringify({cases:cases.length,withSeed:cases.filter(c=>c.seed).length,legacy:summarize(legacy),
  candidate:summarize(candidate),lost,gained,degraded,maxPowerDelta,maxAimDelta},null,2));
