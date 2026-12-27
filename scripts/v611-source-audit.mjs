import {readFileSync,writeFileSync} from 'node:fs';
import {profiles,excelWind} from '../docs/wind-reader/v5/shot-selection.mjs';
import {calculateModel} from '../docs/wind-reader/v5/model-engine.mjs';
const models=['models','extra-models','1w-toma-s7'].flatMap(n=>JSON.parse(readFileSync('docs/wind-reader/v5/'+n+'.json')));
const print=ast=>!ast?'missing':ast[0]==='ref'?ast[1]:ast[0]==='value'?String(ast[1]):ast[0]==='binary'?'('+print(ast[2])+ast[1]+print(ast[3])+')':ast[0]==='unary'?ast[1]+print(ast[2]):ast[0]==='call'?ast[1]+'('+ast[2].map(print).join(',')+')':JSON.stringify(ast);
const manifest={provenance:'Targeted dependency walk of existing compiled Formula Map; original Excel unchanged',models:[],matrix:[]};
for(const profile of profiles.filter(p=>['1W','2W','3W'].includes(p.club))){
 for(const side of ['tail','head']){
  const model=models.find(m=>m.id===profile.id+'-'+side);if(!model)continue;
  const seen=new Set(),rounding=[];
  const walk=(node,cell)=>{
   if(!Array.isArray(node))return;
   if(node[0]==='ref'){
    if(seen.has(node[1]))return;seen.add(node[1]);walk((model.cells??{})[node[1]],node[1]);return;
   }
   if(node[0]==='call'&&['ROUNDDOWN','ROUNDUP','ROUND'].includes(node[1]))rounding.push({cell,formula:print(model.cells[cell]),caliper360Formula:JSON.stringify(model.cells[cell]).includes('ROUNDDOWN')&&print(model.cells[cell]).includes('360-ROUNDDOWN')&&print(model.cells[cell]).endsWith('/360)')});
   for(const child of node)if(Array.isArray(child)){
    if(typeof child[0]==='string')walk(child,cell);else child.forEach(value=>walk(value,cell));
   }
  };
  const root=(model.sheet??'Index')+'!'+model.roots.caliper;walk(['ref',root],root);
  manifest.models.push({id:model.id,club:profile.club,shot:profile.shot,ps:profile.ps,range:profile.distance,spinGroup:profile.spin,
   source:model.source,root,rootFormula:print((model.cells??{})[root]),rounding:rounding.filter((v,i,a)=>a.findIndex(x=>x.cell===v.cell)===i),dependencyCells:seen.size});
  for(const height of [-80,-60,0,20])for(const lie of [75,100]){
   const r=calculateModel(model,{distance:210,height,wind:4,angle:42.7,slope:0,lie,screenMultiplier:1});
   manifest.matrix.push({id:model.id,height,lie,status:r.status,reason:r.reason,
    ...(r.status==='Unsupported'?{}:{rawCaliper:r.caliper,power:r.percent,spin:r.spin,maxSpinViolation:r.spin<0||r.spin>21,powerDerivedCaliper:profile.distance*r.percent/100,delta:r.caliper-profile.distance*r.percent/100})});
  }
 }
}
manifest.screenChecks=[];
for (const m of manifest.models) {
 const model=models.find(v=>v.id===m.id);
 const input={distance:210,height:0,wind:4,angle:42.7,slope:0,lie:100};
 const a=calculateModel(model,{...input,screenMultiplier:1}),b=calculateModel(model,{...input,screenMultiplier:1.125});
 if(a.status!=='Unsupported'&&b.status!=='Unsupported')manifest.screenChecks.push({id:m.id,caliperDelta:b.caliper-a.caliper,powerDelta:b.percent-a.percent,spinDelta:b.spin-a.spin});
}
manifest.families=[];
for(const club of ['1W','2W','3W'])for(const shot of ['dunk','tomahawk','spike','double-tomahawk','double-spike','cobra'])for(const ps of [0,1,2])for(const side of ['head','tail']){
 const matches=manifest.models.filter(m=>m.club===club&&m.shot===shot&&m.ps===ps&&m.id.endsWith('-'+side));
 manifest.families.push({club,shot,ps,side,models:matches.map(m=>m.id),status:matches.length?'mapped':'Unsupported',reason:matches.length?null:'No registered source formula; no coefficients invented'});
}
writeFileSync('reports/v611/caliper-source-map.json',JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({models:manifest.models.length,roundingModels:manifest.models.filter(m=>m.rounding.length).length,comparisons:manifest.matrix.length,valid:manifest.matrix.filter(r=>r.status!=='Unsupported').length}));
