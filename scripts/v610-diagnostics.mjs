import {readFileSync,writeFileSync} from 'node:fs';
import {solveAdvanced,advancedInput} from '../docs/wind-reader/v5/advanced-solver.mjs';
import {simulateAdvanced} from '../docs/wind-reader/v5/advanced-flight.mjs';

const path='reports/v610/batch-results.json';
const batch=JSON.parse(readFileSync(path));
let spinRecovered=0;
const remaining={};
for(const row of batch.baseline86.rows) {
  if(row.status==='Experimental')continue;
  const auto=solveAdvanced({...row.input,spin:null});
  row.autoSpin={status:auto.status,spin:auto.spin,miss:auto.miss,category:auto.failureCategory};
  if(auto.status==='Experimental')spinRecovered++;
  else remaining[auto.failureCategory??auto.status]=(remaining[auto.failureCategory??auto.status]??0)+1;
}
batch.baseline86.autoSpinRecovered=spinRecovered;
batch.baseline86.afterAutoSpin=remaining;
writeFileSync(path,JSON.stringify(batch,null,2)+'\n');

const axes={angle:0.0001,range:0.0001,height:0.0001,lie:0.0001,power:0.000001};
const continuity={provenance:'Synthetic forward-flight continuity probes; no game validation',axes:{}};
for(const axis of Object.keys(axes))continuity.axes[axis]={samples:0,missingIntersection:0,maxDeltaYards:0};
for(const [index,club]of ['1W','2W','3W'].entries())for(const shot of ['dunk','tomahawk','spike'])for(const ps of [0,1,2]) {
  for(const fraction of [0.35,0.55,0.85]) {
    const input={club,shot,ps,range:320-index*20+[0,18,28][ps],distance:225.48,height:-30,
      wind:7,angle:137.3,lie:90,slope:0,spin:10};
    const flight={...advancedInput(input),spin:10};
    const original=simulateAdvanced(flight,fraction,0.01);
    for(const [axis,epsilon]of Object.entries(axes)) {
      const modified={...input};
      if(axis!=='power')modified[axis]+=epsilon;
      const next=simulateAdvanced({...advancedInput(modified),spin:10},fraction+(axis==='power'?epsilon:0),0.01);
      const stats=continuity.axes[axis];
      if(!original||!next){stats.missingIntersection++;continue;}
      stats.samples++;
      stats.maxDeltaYards=Math.max(stats.maxDeltaYards,Math.hypot(original.x-next.x,original.z-next.z)/3.2);
    }
  }
}
writeFileSync('reports/v610/continuity.json',JSON.stringify(continuity,null,2)+'\n');
console.log(JSON.stringify({spinRecovered,remaining,continuity}));
