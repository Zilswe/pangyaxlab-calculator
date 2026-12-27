import {readFileSync,writeFileSync} from 'node:fs';
import {solveAdvanced} from '../docs/wind-reader/v5/advanced-solver.mjs';
const report=JSON.parse(readFileSync('reports/v610/hybrid-audit.json'));
const spinAudit={examined:0,recovered:0,stillNoSolution:0,attempts:0,rows:[]};
for(const row of report.rows){
 if(row.status==='Experimental')continue;
 const input=row.input;
 const spins=Array.from({length:22},(_,spin)=>spin).sort((a,b)=>Math.abs(a-input.spin)-Math.abs(b-input.spin)||a-b);
 let found=null;
 for(const spin of spins){
  // Original requested Spin was already tested with the extended diagnostic search.
  if(spin===input.spin)continue;
  const r=solveAdvanced({...input,spin});spinAudit.attempts++;
  if(r.status==='Experimental'){found={spin:r.spin,power:r.power,aim:r.aim,miss:r.miss};break;}
 }
 spinAudit.examined++;
 if(found)spinAudit.recovered++;else spinAudit.stillNoSolution++;
 spinAudit.rows.push({input,found,classification:found?'fixed-spin-search-constraint':'no-root-found-in-tested-integer-envelope'});
 if(spinAudit.examined%200===0)console.log(JSON.stringify({done:spinAudit.examined,recovered:spinAudit.recovered}));
}
writeFileSync('reports/v610/hybrid-spin-audit.json',JSON.stringify(spinAudit,null,2)+'\n');
console.log(JSON.stringify({...spinAudit,rows:spinAudit.rows.length}));
