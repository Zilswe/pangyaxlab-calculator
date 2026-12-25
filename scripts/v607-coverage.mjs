// Synthetic software probes only. No gameplay observations or private history.
import fs from 'node:fs';
import {profiles,excelWind} from '../docs/wind-reader/v5/shot-selection.mjs';
import {evaluateClubShot} from '../docs/wind-reader/v5/club-engine.mjs';
const models=['models','extra-models'].flatMap(n=>JSON.parse(fs.readFileSync(`docs/wind-reader/v5/${n}.json`)));
const names=['tomahawk','spike','double-tomahawk','double-spike','cobra'];
const bearings=[0,60,90,120,180,240,270,300,360];
const quote=v=>'"'+String(v??'').replaceAll('"','""')+'"';
const csv=[['club','shot','ps','range','flag','height','wind','bearing','branch','status','model','spinGroup','spin','integerPlayable','reason','attempts'].map(quote).join(',')];
const summaries=[];
for(const club of ['1W','2W','3W'])for(const shot of names)for(const ps of [1,2]){
 const family=profiles.filter(p=>p.club===club&&p.shot===shot&&p.ps===ps);
 const ranges=[...new Set(family.map(p=>p.distance))].sort((a,b)=>a-b);
 const summary={club,shot,ps,ranges,groups:[...new Set(family.map(p=>p.spin))],cases:0,referenceOutputs:0,integerPlayable:0,unsupported:0,reasons:{}};
 for(const range of ranges.length?ranges:[null])for(const flag of ranges.length?[160,220,280]:[220])for(const height of ranges.length?[-6,0,6]:[0])for(const bearing of bearings){
  const input={distance:flag,height,wind:3,slope:0,lie:100,screenMultiplier:1,maxSpin:21};
  const result=evaluateClubShot(models,{club,shot,ps,spin:null,distance:range??338},bearing,input,false);
  const usable=result.status!=='Unsupported',integer=usable&&Number.isInteger(result.playableSpin);
  summary.cases++;if(usable)summary.referenceOutputs++;else summary.unsupported++;
  if(integer)summary.integerPlayable++;
  const reason=result.reason??(integer?'Native integer source solution':'Fractional Excel Spin; no validated integer solution');
  if(!usable)summary.reasons[reason]=(summary.reasons[reason]??0)+1;
  csv.push([club,shot,ps,range,flag,height,3,bearing,excelWind(bearing).side,result.status,result.model,result.spinGroup,result.spin,integer,reason,JSON.stringify(result.formulaSelection?.attempts??[])].map(quote).join(','));
 }
 summaries.push(summary);
}
fs.mkdirSync('reports/v607',{recursive:true});
fs.writeFileSync('reports/v607/coverage-cases.csv',csv.join('\n')+'\n');
fs.writeFileSync('reports/v607/coverage-summary.json',JSON.stringify(summaries,null,2)+'\n');
const markdown=['# V6.0.7 Special Shot Formula Coverage','',
 'Reproduce: `node scripts/v607-coverage.mjs`. Synthetic probes, not real gameplay. Exact registered ranges only; no estimation in this matrix. Wind 3m, bearings 0/60/90/120/180/240/270/300/360, flag 160/220/280y, height −6/0/+6m, Lie100%, Slope0, screen1, Actual Spin cap21. Missing families receive 9 direction probes only. Not a claim of full continuous domain support.','',
 '| Club | Shot | PS | Exact effective ranges (y) | Formula groups | Numeric Excel-reference results / probes | Native integer results | Unsupported |',
 '|---|---|---|---|---|---|---|---|'];
for(const s of summaries)markdown.push(`| ${s.club} | ${s.shot} | ${s.ps} | ${s.ranges.join(', ')||'—'} | ${s.groups.join(', ')||'—'} | ${s.referenceOutputs}/${s.cases} | ${s.integerPlayable} | ${s.unsupported} |`);
markdown.push('', 'Every failed probe, exact source attempt and reason is retained in [coverage-cases.csv](coverage-cases.csv); aggregated exact reasons are in [coverage-summary.json](coverage-summary.json). Numeric reference results with fractional Spin are NOT certified integer playable shots. All successful outputs retain Unverified/Estimated game status.','',
 '## Source limitations','',
 '- `320-8 Index!K3` (1W Tomahawk PS1 s7 headwind) remains source/compiler Unsupported. Auto does not repair the comma-union expression. s30 may be evaluated, but rejected if actual Spin exceeds21.',
 '- `new300 Home!AA19/AB19` (Tomahawk PS1 s30) depend on text Z19 and remain an explicit source error.',
 '- `new300 Home!R17` labels the S18:S23/T18:T22 outputs `1w2p to s7`; backing sheet `1w D.toma s7`. Correct registration is PS2 effective328y, accessible as Tomahawk PS2 and Double Tomahawk. Head branch has no HWI root; none is invented.',
 '- 2W/3W Spike and Tomahawk PS2 have no registered model in the existing map. No 1W substitute is used.',
 '- No distinct Cobra or Double Spike sheet/Home output was identified among the existing66 sheets in the three source workbooks. Spike PS2 is not assumed to mean Double Spike.',
 '- Additional 280.xls Spin30 Spike roots exist but are not yet a verified executable mapping: Home!H35:H38 → `286+6สไป 30!B9:B12`; Home!L35:L38 → `280+6 สไป 30 !B42:B45`; Home!N27:N30 → `สไป 30 276+6!B9:B12`. Profile/PS/output-unit validation is missing; they are not falsely marked absent or enabled.',
 '- FALSE/non-numeric table results, power outside0–100%, source errors and actual Spin outside0–21 remain Unsupported. This matrix does not certify integer inverse solutions where none exists.',
 '- Dynamic/interpolated ranges remain the existing model only, with their uncertainty labels; this fix does not extend coefficients or physics.');
fs.writeFileSync('reports/v607/COVERAGE.md',markdown.join('\n')+'\n');
console.log(JSON.stringify({configurations:summaries.length,probes:summaries.reduce((n,s)=>n+s.cases,0),numeric:summaries.reduce((n,s)=>n+s.referenceOutputs,0),integer:summaries.reduce((n,s)=>n+s.integerPlayable,0),unsupported:summaries.reduce((n,s)=>n+s.unsupported,0)}));
