const key='pangyaxlab.v5.smartInputHistory.v1';
const fields=new Set(['distance','height','wind','angle','normal','slope','lie']);
export function createSmartHistory(storage,now=()=>Date.now()){
 let state={version:1,entries:[],pairs:[]};
 try{const s=JSON.parse(storage.getItem(key));if(s?.version===1&&Array.isArray(s.entries)&&Array.isArray(s.pairs))state=s;}catch{}
 const valid=(f,v)=>fields.has(f)&&v!==''&&v!==null&&Number.isFinite(Number(v));
 function save(){storage.setItem(key,JSON.stringify(state));}
 function record(field,value){if(!valid(field,value))return;const v=Number(value),old=state.entries.find(x=>x.field===field&&x.value===v);if(old){old.count++;old.time=now();}else state.entries.push({field,value:v,count:1,time:now()});save();}
 function pair(distance,height){if(!valid('distance',distance)||!valid('height',height))return;distance=Number(distance);height=Number(height);const old=state.pairs.find(x=>x.distance===distance&&x.height===height);if(old){old.count++;old.time=now();}else state.pairs.push({distance,height,count:1,time:now()});save();}
 function suggest(field,prefix='',order='recent'){return state.entries.filter(x=>x.field===field&&String(x.value).startsWith(prefix)).sort((a,b)=>order==='frequent'?b.count-a.count||b.time-a.time:b.time-a.time).slice(0,20).map(x=>({...x}));}
 return {record,pair,suggest,pairs:distance=>state.pairs.filter(x=>x.distance===Number(distance)).map(x=>({...x})),export:()=>JSON.stringify(state),merge(text){const s=JSON.parse(text);if(s.version!==1||!Array.isArray(s.entries)||!Array.isArray(s.pairs))throw Error('Invalid history backup');const next=JSON.parse(JSON.stringify(state));for(const x of s.entries){if(!valid(x.field,x.value)||!Number.isFinite(x.count)||x.count<1||!Number.isFinite(x.time))throw Error('Invalid entry');const old=next.entries.find(y=>y.field===x.field&&y.value===x.value);if(old){old.count=Math.max(old.count,x.count);old.time=Math.max(old.time,x.time);}else next.entries.push({...x});}for(const x of s.pairs){if(!valid('distance',x.distance)||!valid('height',x.height))throw Error('Invalid pair');if(!next.pairs.some(y=>y.distance===x.distance&&y.height===x.height))next.pairs.push({...x});}state=next;save();}};
}
