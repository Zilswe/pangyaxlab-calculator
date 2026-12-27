import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {solveAdvanced, advancedInput} from '../docs/wind-reader/v5/advanced-solver.mjs';
import {simulateAdvanced} from '../docs/wind-reader/v5/advanced-flight.mjs';
import {solvePhysicsShot} from '../docs/wind-reader/v5/physics-solver.mjs';

// Deterministic strata; software scenarios, never real gameplay observations.
const started=performance.now();
const summary={provenance:'Synthetic stratified model exercise; no real-game accuracy inference',cases:0,solved:0,noSolution:0,unsupported:0,maxResidual:0,maxEvaluations:0,maxMilliseconds:0,
  families:{},failures:{},continuity:{samples:0,maxDeltaYards:0},baseline86:{rows:[],recovered:0,remaining:{}}};
const increment=(o,k)=>{o[k]=(o[k]??0)+1;};
const base={slope:0,maxSpin:21};
for(let family=0;family<27;family++) {
  const club=['1W','2W','3W'][Math.floor(family/9)];
  const shot=['dunk','tomahawk','spike'][Math.floor(family/3)%3];
  const ps=family%3;
  const name=club+'/'+shot+'/PS'+ps;
  const coverage={cases:0,solved:0,noSolution:0}; summary.families[name]=coverage;
  for(let j=0;j<372;j++) {
    const normal=320-20*Math.floor(family/9)+[-20,-10,0,10,20][j%5];
    const input={...base,club,shot,ps,range:normal+[0,18,28][ps],
      distance:[30,57.99,58,100,150,200,250,300,350,400][j%10]+(j%3)*0.013,
      height:[-80,-79.53,-60,-20,-6,0,6,20][Math.floor(j/10)%8],
      wind:Math.floor(j/3)%10,angle:(j%73)*5,lie:75+(Math.floor(j/7)%26),spin:j%22};
    const start=performance.now(); const result=solveAdvanced(input);
    const elapsed=performance.now()-start;
    summary.cases++; coverage.cases++;
    summary.maxMilliseconds=Math.max(summary.maxMilliseconds,elapsed);
    summary.maxEvaluations=Math.max(summary.maxEvaluations,result.evaluations??0);
    if(result.status==='Experimental') {
      summary.solved++;coverage.solved++;
      summary.maxResidual=Math.max(summary.maxResidual,result.miss);
      assert.ok(result.miss<=0.02);
      const p=simulateAdvanced({...advancedInput(input),spin:result.spin},result.power,result.aim);
      assert.ok(Math.hypot(p.x/3.2,p.z/3.2-input.distance)<=0.02);
      if(j%31===0){
        const plus=simulateAdvanced({...advancedInput({...input,angle:(input.angle+0.0001)%360}),spin:result.spin},result.power,result.aim);
        if(plus){summary.continuity.samples++;summary.continuity.maxDeltaYards=Math.max(summary.continuity.maxDeltaYards,Math.hypot(p.x-plus.x,p.z-plus.z)/3.2);}
      }
    } else if(result.status==='No solution') {
      summary.noSolution++;coverage.noSolution++;
      increment(summary.failures,result.failureCategory);
    } else {
      summary.unsupported++;throw Error('Unexpected Unsupported '+JSON.stringify({input,result}));
    }
  }
  console.log(JSON.stringify({family:name,done:summary.cases,elapsedSeconds:(performance.now()-started)/1000}));
}
for(const [club,range]of [['1W',320],['2W',300],['3W',280]])for(const height of [-80,0,20])for(const lie of [75,100])for(let spin=0;spin<=21;spin++){
  const input={...base,club,range,shot:'dunk',ps:0,height,lie,spin,wind:spin%10,angle:spin*360/21,distance:60+spin*10};
  const old=solvePhysicsShot(input);
  if(old.status!=='No solution')continue;
  const next=solveAdvanced(input);
  if(next.status==='Experimental')summary.baseline86.recovered++;
  else increment(summary.baseline86.remaining,next.failureCategory??next.status);
  summary.baseline86.rows.push({input,previousReason:old.reason,status:next.status,category:next.failureCategory,diagnostics:next.diagnostics});
}
summary.elapsedSeconds=(performance.now()-started)/1000;
assert.equal(summary.cases,10044);assert.equal(summary.baseline86.rows.length,86);
writeFileSync('reports/v610/batch-results.json',JSON.stringify(summary,null,2)+'\n');
console.log(JSON.stringify({...summary,baseline86:{...summary.baseline86,rows:summary.baseline86.rows.length}}));
