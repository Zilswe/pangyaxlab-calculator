// Before/after engine regression, NOT an independent Excel reference generator.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const phase=process.argv[2];
if(!['before','after'].includes(phase))throw Error('Usage: node scripts/recovery-coverage.mjs before|after [evidence-directory]');
const root=process.argv[3]??'/workspace/recovery-evidence';fs.mkdirSync(root,{recursive:true});
const engineDir=path.resolve(process.argv[4]??'docs/wind-reader/v5');
const baselineHashes={"club-engine.mjs": "dfe48f25212e719bff6c5c00afcd2bf3c5f9608a07554a3df38c5d6664723f3c", "parametric-engine.mjs": "d3e79f722f1bf374e0c2b3397358881bd4fe31c3acb89f9c1e199079f40e155a", "shot-selection.mjs": "ce2eff907626f74fba906b2fbcf8e338b9a43f4c5ae911cfd578fdc417ffb0cf"};
if(phase==='before')for(const [file,sha]of Object.entries(baselineHashes)){
 if(createHash('sha256').update(fs.readFileSync(path.join(engineDir,file))).digest('hex')!==sha)throw Error('Before mode requires an unchanged ef3ede3 worktree engine directory as argument4');
}
const {evaluateClubShot}=await import(pathToFileURL(path.join(engineDir,'club-engine.mjs')));
const models=(phase==='before'?['models','extra-models']:['models','extra-models','1w-toma-s7']).flatMap(n=>JSON.parse(fs.readFileSync(path.join(engineDir,n+'.json'))));
const conditions=[];
for(const wind of [0,2,6,9])for(const angle of [0,45,90,120,180,240,270,315,360])for(const high of [false,true])conditions.push({distance:high?260.43:160.37,height:high?6:-6,wind,angle,slope:high?.15:-.15,lie:high?98:100,screenMultiplier:high?1.5:1,maxSpin:21});
for(const height of [-80,-20,0,20])for(const distance of [120.25,220,300])conditions.push({distance,height,wind:5,angle:120,slope:0,lie:85,screenMultiplier:1,maxSpin:21});
const rows=[];
for(const [club,offset]of [['1W',0],['2W',20],['3W',40]])for(const shot of ['dunk','tomahawk','spike'])for(const ps of [0,1,2])for(const base of [300,310,320])for(const [condition,input]of conditions.entries()){
 const range=base-offset+[0,18,28][ps];
 const choice={club,shot,ps,spin:null,distance:range};
 const r=evaluateClubShot(models,choice,input.angle,input,true);
 const {status,model,method,caliper,percent,spin,pbScreen,aimScreen,hwi,reason,hwiCoefficient}=r;
 rows.push({club,shot,ps,base,range,condition,status,model,method,caliper,percent,spin,pbScreen,aimScreen,hwi,hwiCoefficient,reason});
}
if(phase==='before'){
 fs.writeFileSync(root+'/before.json',JSON.stringify({conditions,rows}));
 console.log(JSON.stringify({phase,cases:rows.length,unsupported:rows.filter(r=>r.status==='Unsupported').length}));
}else{
 const before=JSON.parse(fs.readFileSync(root+'/before.json'));
 if(JSON.stringify(conditions)!==JSON.stringify(before.conditions))throw Error('Before/after conditions changed');
 const summary=new Map(),changes=[];let exactChanged=0;
 const fields=['caliper','percent','spin','pbScreen','aimScreen','hwi'];
 for(let i=0;i<rows.length;i++){
  const b=before.rows[i],a=rows[i],key=[a.club,a.shot,a.ps].join('/');
  const s=summary.get(key)??{club:a.club,shot:a.shot,ps:a.ps,cases:0,beforeUnsupported:0,afterUnsupported:0,recovered:0,estimated:0,lost:0};
  s.cases++;s.beforeUnsupported+=b.status==='Unsupported';s.afterUnsupported+=a.status==='Unsupported';s.recovered+=a.status==='Recovered';s.estimated+=a.status==='Estimated';s.lost+=b.status!=='Unsupported'&&a.status==='Unsupported';summary.set(key,s);
  if(b.status==='Unverified'&&(a.status!==b.status||fields.some(k=>!Object.is(a[k],b[k]))))exactChanged++;
  if(b.status!==a.status||fields.some(k=>!Object.is(a[k],b[k])))changes.push({before:b,after:a,input:conditions[a.condition]});
 }
 const sums=[...summary.values()];
 const result={cases:rows.length,beforeUnsupported:sums.reduce((n,s)=>n+s.beforeUnsupported,0),afterUnsupported:sums.reduce((n,s)=>n+s.afterUnsupported,0),exactChanged,lost:sums.reduce((n,s)=>n+s.lost,0),byFamily:sums};
 fs.mkdirSync('reports/recovery',{recursive:true});
 fs.writeFileSync('reports/recovery/coverage.json',JSON.stringify(result,null,2)+'\n');
 fs.writeFileSync('reports/recovery/changed-cases.json',JSON.stringify({provenance:'Synthetic engine-to-engine comparisons, not gameplay or independent Excel expected values.',changes},null,2)+'\n');
 const quote=v=>'"'+String(v??'').replaceAll('"','""')+'"';
 const csv=[['club','shot','ps','1wBase','effectiveRange','condition','flag','height','wind','bearing','lie','slope','screen','before','after','model','reason'].map(quote).join(',')];
 rows.forEach((a,i)=>{const c=conditions[a.condition];csv.push([a.club,a.shot,a.ps,a.base,a.range,a.condition,c.distance,c.height,c.wind,c.angle,c.lie,c.slope,c.screenMultiplier,before.rows[i].status,a.status,a.model,a.reason].map(quote).join(','));});
 fs.writeFileSync('reports/recovery/coverage-cases.csv',csv.join('\n')+'\n');
 const md=['# Formula Recovery — Coverage before/after','',`Baseline ef3ede3; ${rows.length} synthetic probes; 1W base sets300/310/320, each club’s own offsets0/20/40 and PS bonuses0/18/28. Each of81 profiles has84 systematic conditions. Wind0/2/6/9, dashboard0/45/90/120/180/240/270/315/360, flag120.25/160.37/220/260.43/300y, height−80/−20/−6/0/+6/+20m, Lie85/98/100%, Slope−0.15/0/+0.15, screen1/1.5. This is structured sampling, not the full Cartesian domain. MaxSpin21.`, '', '| Club | Shot | PS | Probes | Unsupported before | Unsupported after | Recovered | Estimated | Lost working |','|---|---|---|---:|---:|---:|---:|---:|---:|'];
 for(const s of sums)md.push(`| ${s.club} | ${s.shot} | ${s.ps} | ${s.cases} | ${s.beforeUnsupported} | ${s.afterUnsupported} | ${s.recovered} | ${s.estimated} | ${s.lost} |`);
 md.push('',`Exact outputs changed: ${exactChanged}. Lost working results: ${result.lost}. Unsupported reduction: ${result.beforeUnsupported-result.afterUnsupported}.`, '', 'Counts are software cases, never real-shot samples. Fractional Spin and Excel-unit warnings remain; numeric output is not proof of a validated integer shot or gameplay accuracy. Missing club/shot/PS families remain Unsupported; no cross-club substitute is used. Changed conditions and both outcomes are in [changed-cases.json](changed-cases.json).');
 fs.writeFileSync('reports/recovery/COVERAGE.md',md.join('\n')+'\n');
 console.log(JSON.stringify(result));
 if(exactChanged||result.lost)process.exitCode=1;
}
