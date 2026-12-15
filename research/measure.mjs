import fs from 'node:fs';
import {gzipSync} from 'node:zlib';
import {equations,evaluate} from '../wind-reader/v4/equations.mjs';
import {solve,woodKnot} from '../wind-reader/v4/unified.mjs';
import {manualWind} from '../wind-reader/v4/integration.mjs';
import {estimateAim} from '../manual-v1/estimated-aim.mjs';
import {observations} from '../manual-v1/calibration-observations.mjs';
import {cases} from '../manual-v1/v412-cases.mjs';
import {sample006,sample007,sample008,sample009} from '../wind-reader/v4/field-validation.mjs';
const json=path=>JSON.parse(fs.readFileSync(path+'.json'));
const data=json('wind-reader/v4/physics'),woods=json('wind-reader/v4/woods');
const cache=new Map();
const load=k=>{
  if(!cache.has(k))cache.set(k,k==='woods'?woods:json('manual-v1/'+k));
  return cache.get(k);
};
const save=(file,obj)=>fs.writeFileSync('research/'+file+'.json',JSON.stringify(obj,null,1));
const fields=['pb','percent','caliper','spin'];
const stats={},failures=[];
function sample(group,key,y,x,context){
  if(!Number.isFinite(y))return;
  const row=(stats[group]??={})[key]??={n:0,sum:0,relative:0,relativeN:0,max:0};
  const e=Math.abs(y-x);
  if(!Number.isFinite(x)){failures.push({group,key,y,x,context});return;}
  row.n++;row.sum+=e;
  if(y!==0){row.relative+=e/Math.abs(y);row.relativeN++;}
  if(e>row.max){row.max=e;row.worst=context;}
  if(e>1e-7&&group.startsWith('parity'))failures.push({group,key,y,x,context});
}
function parity(i,params,values,label){
  const model=data.models[i],read=equations(data,params),n=model.club==='6I'?3:4;
  for(let j=0;j<n*2;j++){
    if(!Number.isFinite(values[j]))continue;
    const context={i,...params,side:j<n?'VF':'VB'};
    let actual;try{actual=read(model.ids[j]);}catch{actual='error';}
    sample('parity '+label,fields[j%n],values[j],actual,context);
  }
}
for(const [i,[distance,elevation,wind,angle,slope,terrain],normal,v] of json('research/caches'))
  parity(i,{normal,distance,elevation,wind,angle,slope,terrain},v,'stored');
for(const r of json('manual-v1/tools/profile-backtest-calc').filter(r=>r.family==='renewal')){
  const [distance,elevation,wind,angle]=r.inputs;
  const i=data.models.findIndex(m=>m.club==='1W'&&m.base===r.normal&&m.card===r.card&&m.shot===(r.shot==='toma7'?'toma':'dunk')&&m.spin===Number(r.shot.slice(4)));
  parity(i,{distance,elevation,wind,angle,slope:0,terrain:1,normal:r.normal},
    [...(r.side==='VB'?Array(4):[]),...fields.map(k=>r.result[k])],'existingCalc');
}
for(const file of ['variable','replay'])
  for(const [i,p,v] of json('research/'+file))parity(i,p,v,'freshCalc');
for(const [i,answers,[distance,elevation,wind,angle]] of json('research/woods-cache')){
  for(const [j,row] of answers.entries()){
    const m=woods[i],context={distance,elevation,wind,angle,windSide:j?'VB':'VF',power:m.shot==='dunk'?m.normal:m.power,spin:null};
    const answer=woodKnot(m,context);
    row.forEach((expected,k)=>sample('parity woodsCalc',fields[k],expected,answer[fields[k]],{i,...context}));
  }
}
const rows=[],coverage=[];
for(const [i,m] of data.models.entries()){
  const ranges=m.club==='6I'?[140,142,144,146,148,150,152,154,156]:m.base?[m.base]:Array.from({length:47},(_,k)=>230+k);
  let accepted=0,total=0;
  const rejected={};
  const reject=reason=>rejected[reason]=(rejected[reason]??0)+1;
  for(const normal of ranges)for(const distance of m.club==='6I'?[4.99,5,10,25,35,50,60,60.01]:[130,181.14,197.8,224.42,230.83,239.41,265,281,299,315,340])
  for(const [wind,elevation,dial] of [[0,0,0],[4,-1.33,156.5],[1,-3.1,159.1],[4,-7.55,209],[2,2,45],[7,-3.65,354.8],[9,5,90],[3,1,270],[5,0,180]]){
    total++;
    const input={normal,distance,elevation,wind,...manualWind(dial)};
    if(m.club==='6I'&&(distance<5||distance>60)){reject('distance');continue;}
    try{
      const r=evaluate(data,m,input);
      rows.push([i,normal,distance,elevation,wind,dial,r.percent,r.caliper,r.pb,r.spin,estimateAim(r.pb,input).aimDegrees]);accepted++;
    }catch(e){if(!(e instanceof RangeError))throw e;reject(e.message);}
  }
  coverage.push({i,source:m.source,club:m.club,base:m.base,shot:m.shot,spin:m.spin,total,accepted,rejected});
}
fs.writeFileSync('research/grid.json.gz',gzipSync(JSON.stringify(rows)));
for(const shot of ['toma','spike'])for(const club of ['1W','2W','3W'])for(const card of [6,8]){
  const ms=data.models.filter(m=>m.club===club&&m.shot===shot&&m.card===card&&m.spin===7).sort((a,b)=>a.base-b.base);
  for(const [i,m] of ms.entries())if(i&&i<ms.length-1){
    const l=ms[i-1],h=ms[i+1];
    for(let distance=180;distance<=360;distance+=5)for(const [elevation,wind,angle] of [[0,0,0],[-3,4,20],[1,2,80]])for(const windSide of ['VF','VB']){
      const context={normal:m.base,distance,elevation,wind,angle,windSide};
      try{
        const [a,b,c]=[l,m,h].map(x=>evaluate(data,x,context));
        for(const k of fields)sample('holdout '+[shot,club,card].join('/'),k,b[k],a[k]+(c[k]-a[k])*(m.base-l.base)/(h.base-l.base),context);
      }catch(e){if(!(e instanceof RangeError))throw e;}
    }
  }
}
const real=observations.map(o=>({...o,id:'early-'+o.id,actual:{...o.actual,aim:o.actual.aimDegrees}}));
for(const [id,r] of Object.entries(cases))if(!id.startsWith('291'))real.push({...r,id,normal:r.club,elevation:r.height,...(r.dial==null?{angle:null}:manualWind(r.dial))});
real.push({id:'004',normal:287,calculatorNormal:285,distance:224.42,elevation:-3.41,wind:4,...manualWind(208.4),actual:{caliper:259.7,spin:10,aim:.50,side:'right'},attempts:5,made:5});
for(const [j,s] of [sample006,sample007,sample008,sample009].entries())real.push({id:String(j+6).padStart(3,'0'),aggregate:s.aggregate,...s.reference});
for(const s of real){
  s.club='1W';s.shot='dunk';s.mode='normal';
  if(!Number.isFinite(s.angle))continue;
  const compare=async normal=>solve(load,()=>data,{...s,normal,card:8,powerBonus:10,spin:null},{angle:s.angle,windSide:s.windSide});
  const answer=await compare(s.normal);
  s.predictions=[answer.result,...answer.candidates];
  if(s.calculatorNormal)s.asPlayed=await compare(s.calculatorNormal);
  for(const p of s.predictions)if(!p.error){
    const actual=s.actual,aim=p.aim?.aimDegrees;
    const target=actual.aimRange?Math.min(actual.aimRange.max,Math.max(aim,actual.aimRange.min)):actual.aim;
    p.delta={};
    for(const [k,y,x] of [['aim',target,aim],['caliper',actual.caliper,p.caliper],['spin',actual.spin,p.spin]]){
      if(!Number.isFinite(y)||!Number.isFinite(x))continue;
      p.delta[k]=x-y;
      if(!p.range)sample('game single-output',k,y,x,s.id);
    }
  }
}
save('gameplay',{conditions:real,aggregateOnly:[{id:'005',normal:285,made:17,attempts:18,miss:{usedAim:.28,predictedAim:.27,cause:null}},{id:'003',wind:4,attempts:3,made:3,angle:null}]});
for(const g of Object.values(stats))for(const row of Object.values(g)){
  row.mae=row.sum/row.n;row.meanRelative=row.relativeN?row.relative/row.relativeN:null;
}
save('metrics',{stats,failures,coverage,accepted:rows.length,total:coverage.reduce((v,c)=>v+c.total,0)});
console.log(rows.length,failures.length,failures.slice(0,3));
