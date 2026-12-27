import {writeFileSync} from 'node:fs';import assert from 'node:assert/strict';
import {solveAdvanced} from '../docs/wind-reader/v5/advanced-solver.mjs';
const report={provenance:'Synthetic elevation-focused model sweep; no game observations or calibration fit',cases:0,solved:0,noSolution:0,maxResidual:0,heights:{},maxFlightTime:0};
for(const [i,club]of ['1W','2W','3W'].entries())for(const shot of ['dunk','tomahawk','spike'])for(const ps of [0,1,2]){
 for(const height of [-80,-79,-70,-60,0,10,20])for(const wind of [0,4,9])for(const lie of [75,100])for(const spin of [9,10]){
  const input={club,shot,ps,range:320-i*20+[0,18,28][ps],distance:wind===4?210:230,height,wind,angle:[0,90,179.5,270,360][report.cases%5],lie,slope:0,spin,maxSpin:21};
  const r=solveAdvanced(input);report.cases++;const key=String(height);const entry=report.heights[key]??={cases:0,solved:0,noSolution:0};entry.cases++;
  if(r.status==='Experimental'){assert.ok(r.miss<=.02);assert.ok(Math.abs(r.landing.y-height*1.094)<1e-9);assert.ok(r.path.at(-2).y>r.path.at(-1).y);report.solved++;entry.solved++;report.maxResidual=Math.max(report.maxResidual,r.miss);report.maxFlightTime=Math.max(report.maxFlightTime,r.time);}
  else{assert.equal(r.status,'No solution');report.noSolution++;entry.noSolution++;}
 }
}
writeFileSync('reports/v611/height-batch.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
