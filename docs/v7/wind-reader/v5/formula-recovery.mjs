// Narrow, source-backed output-wrapper repairs. Original models stay immutable.
// No recovered model is an Exact model or a validated game-unit conversion.
const cache=new WeakMap();
export const FORMULA_PRIORITY=['Exact','Recovered','Calibrated','Estimated','Unsupported'];
export function formulaRank(result){
 const rank=FORMULA_PRIORITY.indexOf(result.status==='Unverified'?'Exact':result.status);
 return rank<0?FORMULA_PRIORITY.length-1:rank;
}
const aim=(sheet,pb)=>['binary','*',['binary','/',['ref',sheet+'!'+pb],
  ['binary','/',['ref',sheet+'!B1'],['value',186]]],['value',0.1]];

export function recoveredModel(models,model){
 let entries=cache.get(models);
 if(!entries){entries=new Map();cache.set(models,entries);}
 if(entries.has(model))return entries.get(model);
 let cells,repair;
 if(model.id==='1-9-head'&&model.status==='Unsupported'&&model.reason?.includes('Index!K3')){
  // This existing dependency closure includes the real headwind B27:B30 roots.
  // It is not the tailwind trajectory or another club's coefficients.
  const closure=models.find(m=>m.source==='320-8'&&m.sheet==='1w toma s7'&&m.cells?.['1w toma s7!B27']);
  if(!closure)return null;
  cells={...closure.cells,
   'Index!B7':['value',45],'Index!B9':['value',1],
   'Index!K2':['binary','*',['binary','/',['ref','1w toma s7!B27'],['ref','Index!B7']],['ref','Index!B9']],
   'Index!K3':aim('Index','K2'),
   'Index!K4':['ref','1w toma s7!B28'],
   'Index!K5':['ref','1w toma s7!B29'],
   'Index!K6':['ref','1w toma s7!B30'],
   // Original K7 is empty; do not synthesize a headwind HWI.
   'Index!K7':['value',null],
  };
  repair={cell:'Index!K3',original:'=(K2,K2/(B1/186))*0.1',
   recovered:'=(K2/(B1/186))*0.1',
   evidence:['320-8 Index!J3/K11/S19','new300 Home!H19/L19/T19'],
   dependencies:['320-8 1w toma s7!B27:B30','Index!K2','Index!B7/B9'],
   hwi:'Unavailable: original Index!K7 is empty'};
 }else if(['toma328-s30-tail','toma328-s30-head'].includes(model.id)){
  const pb=model.roots.pbScreen,cell=model.roots.aimScreen,ref='Home!'+cell;
  const original=['binary','/',['ref','Home!'+pb],['ref','Home!Z19']];
  if(JSON.stringify(model.cells[ref])!==JSON.stringify(original))return null;
  cells={...model.cells,[ref]:aim('Home',pb)};
  repair={cell:ref,original:`=${pb}/Z19`,recovered:`=(${pb}/(B1/186))*0.1`,
   evidence:['new300 Home!W19/X19/S19/T19','320-8 Index!R11/S11'],
   dependencies:[`new300 Home!${pb}`,'new300 1w 2ps toma s30'],
   hwi:'Unchanged original source root'};
 }
 const result=cells?{...model,status:'compiled',cells,recovery:{...repair,
  status:'Recovered',validation:'Independent repaired-copy worksheet parity; not original Exact or gameplay validation'}}:null;
 if(result)entries.set(model,result);
 return result;
}
