import {readFileSync,writeFileSync,mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {solveAdvanced} from '../docs/wind-reader/v5/advanced-solver.mjs';
import {simulateAdvanced} from '../docs/wind-reader/v5/advanced-flight.mjs';
import {advancedInput} from '../docs/wind-reader/v5/advanced-solver.mjs';
let baselinePath=process.env.BASELINE_SOLVER;
if (!baselinePath) {
 const directory=mkdtempSync(join(tmpdir(),'xlab-hybrid-baseline-'));
 for (const filename of ['advanced-solver.mjs','physics-solver.mjs']) {
  const originalURL=new URL('../docs/wind-reader/v5/'+filename,import.meta.url);
  const source=execFileSync('git',['show','7840a5b:docs/wind-reader/v5/'+filename],{encoding:'utf8'});
  const rewritten=source.replace(/from (['"])([^'"]+)\1/g,(full,quote,specifier)=>{
   const target=filename==='advanced-solver.mjs'&&specifier==='./physics-solver.mjs'
    ? pathToFileURL(join(directory,'physics-solver.mjs')) : new URL(specifier,originalURL);
   return 'from '+quote+target.href+quote;
  });
  writeFileSync(join(directory,filename),rewritten);
 }
 baselinePath=join(directory,'advanced-solver.mjs');
}
const {solveAdvanced:baseline}=await import(pathToFileURL(baselinePath));
const report={provenance:'Synthetic baseline strata only. No empirical game validation or proof of physical impossibility.',
  baseline:'7840a5b7da9a',cases:0,workingUnchanged:0,previousFailures:0,recovered:0,remaining:{},recoveryMethods:{},rows:[],legacy61:[]};
for(let family=0;family<27;family++){
 const club=['1W','2W','3W'][Math.floor(family/9)],shot=['dunk','tomahawk','spike'][Math.floor(family/3)%3],ps=family%3;
 for(let j=0;j<372;j++){
  const normal=320-20*Math.floor(family/9)+[-20,-10,0,10,20][j%5];
  const input={slope:0,maxSpin:21,club,shot,ps,range:normal+[0,18,28][ps],
    distance:[30,57.99,58,100,150,200,250,300,350,400][j%10]+(j%3)*0.013,
    height:[-80,-79.53,-60,-20,-6,0,6,20][Math.floor(j/10)%8],wind:Math.floor(j/3)%10,
    angle:(j%73)*5,lie:75+(Math.floor(j/7)%26),spin:j%22};
  const old=baseline(input),next=solveAdvanced(input,{}, {forceCoupled:true}); report.cases++;
  if(old.status==='Experimental'){
   assert.equal(next.status,'Experimental');
   for(const field of ['caliper','percent','spin','aimDegrees','aimYards','miss'])assert.equal(next[field],old[field]);
   report.workingUnchanged++;
  }else{
   assert.equal(old.status,'No solution');report.previousFailures++;
   if(next.status==='Experimental'){
    const p=simulateAdvanced({...advancedInput(input),spin:next.spin},next.power,next.aim);
    assert.ok(Math.hypot(p.x/3.2,p.z/3.2-input.distance)<=0.02);
    report.recovered++;report.recoveryMethods[next.numericalRecovery]=(report.recoveryMethods[next.numericalRecovery]??0)+1;
   }else{
    assert.equal(next.status,'No solution');
    report.remaining[next.failureCategory]=(report.remaining[next.failureCategory]??0)+1;
   }
   report.rows.push({input,previousCategory:old.failureCategory,status:next.status,
     category:next.failureCategory,residual:next.miss,evaluations:next.evaluations,coupledEvaluations:next.coupledEvaluations,
     sampledEnvelope:next.diagnostics,certificate:next.status==='Experimental'?'substitution-residual':'bounded-numerical-search-only'});
  }
 }
 console.log(JSON.stringify({family,done:report.cases,recovered:report.recovered}));
}
const oldBatch=JSON.parse(readFileSync('reports/v610/batch-results.json'));
for(const row of oldBatch.baseline86.rows.filter(row=>row.status!=='Experimental'&&row.autoSpin?.status!=='Experimental')){
 const next=solveAdvanced({...row.input,spin:null},{}, {forceCoupled:true});
 report.legacy61.push({input:row.input,status:next.status,category:next.failureCategory,residual:next.miss,
   diagnostics:next.diagnostics,evaluations:next.evaluations,certificate:next.status==='Experimental'?'substitution-residual':'bounded-numerical-search-only'});
}
assert.equal(report.cases,10044);assert.equal(report.previousFailures,2809);assert.equal(report.legacy61.length,61);
writeFileSync('reports/v610/hybrid-audit.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,rows:report.rows.length,legacy61:report.legacy61.length}));
