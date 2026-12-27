import {readFileSync,writeFileSync} from 'node:fs';
import {profiles,excelWind} from '../docs/wind-reader/v5/shot-selection.mjs';
import {calculateModel} from '../docs/wind-reader/v5/model-engine.mjs';
import {sourceQuantization,sourceIntegerPhase,relaxedSpinCaliper} from '../docs/wind-reader/v5/source-quantization.mjs';
const models=['models','extra-models','1w-toma-s7'].flatMap(n=>JSON.parse(readFileSync('docs/wind-reader/v5/'+n+'.json')));
const report={provenance:'Existing native formula dependency study; synthetic conditions, not gameplay data',rows:[],clubs:{}};
for(const profile of profiles)for(const angle of [60,120]){
 const model=models.find(m=>m.id===profile.id+'-'+excelWind(angle).side);if(!model)continue;
 const input={club:profile.club,shot:profile.shot,ps:profile.ps,range:profile.distance,distance:210,height:-70,wind:4,angle,lie:100,slope:0,screenMultiplier:1};
 const raw=calculateModel(model,{...input,angle:excelWind(angle).angle});
 const trace=sourceQuantization(model,input,raw);
 const targets=Number.isFinite(raw.spin)?[...new Set([Math.floor(raw.spin),Math.ceil(raw.spin)])].filter(s=>s>=0&&s<=21):[];
 report.rows.push({club:profile.club,shot:profile.shot,ps:profile.ps,model:model.id,range:profile.distance,trace,targets,phaseOptions:targets.map(s=>({...sourceIntegerPhase(trace,s),requested:s})),relaxedOptions:targets.map(s=>({...relaxedSpinCaliper(trace,s),requested:s}))});
}
for(const club of ['1W','2W','3W',...Array.from({length:9},(_,i)=>(i+1)+'I'),'PW','SW']){
 const rows=report.rows.filter(r=>r.club===club);
 report.clubs[club]={mappings:rows.length,quantizerVerified:rows.filter(r=>r.trace.status==='Source equation verified').length,
  spinPhaseVerified:rows.filter(r=>r.trace.spinPhaseStatus==='Source equation verified').length,
  unsupported:rows.filter(r=>r.trace.status==='Unsupported').length,
  ...(rows.length?{}:{reason:'No registered native formula in available map; no 1W coefficients borrowed'})};
}
writeFileSync('reports/v611/phase-audit.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({rows:report.rows.length,clubs:report.clubs}));
