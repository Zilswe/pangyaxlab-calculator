import { calculateC } from './c-engine.mjs';
import { manualWind } from './integration.mjs';

const radians = degrees => degrees*Math.PI/180;
const degreesApart = (a,b) => Math.abs((a-b+540)%360-180);
const crosswind = (speed,angle) => speed*Math.sin(radians(angle));

export function observedC(distance, speed, angle, aim) {
  if (![distance,speed,angle,aim].every(Number.isFinite) || distance<=0 || speed<=0 ||
      angle<=0 || angle>90 || aim<0 || aim>=90) return null;
  // Below 1m lateral component the inverse is too sensitive to angle error.
  const lateralWind = crosswind(speed,angle);
  return lateralWind>=1 ? distance*Math.tan(radians(aim))/(1.5*lateralWind) : null;
}

function observedSample(row) {
  const {input,actual} = row;
  if (row.predicted?.kind === 'special' || row.outcome!=='holed' || actual.windDial==null ||
      actual.club!==input.club || actual.normal!==input.normal) return null;
  const wind = manualWind(actual.windDial);
  if (!wind) return null;
  const c = observedC(input.distance,input.wind,wind.angle,actual.aim);
  const baseline = calculateC({...input,speed:input.wind,angle:wind.angle});
  if (baseline.error) return null;
  return {input,actual,wind,c,baseline};
}

export function windDiagnostics(shots) {
  const groups = new Map();
  const seen = new Set();
  for (const row of shots) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    const sample = observedSample(row);
    if (!sample || sample.c===null) continue;
    const {input,actual,wind,c,baseline} = sample;
    const lowerAngle = Math.min(75,Math.floor(wind.angle/15)*15);
    const lowerHeight = Math.floor(input.elevation/2)*2;
    const key = `${input.club} ${input.normal}y · Spin ${actual.spin??'—'} · ${input.wind}m · ${wind.windSide} ${lowerAngle}–${lowerAngle+15}° · สูง ${lowerHeight} ถึง <${lowerHeight+2}m`;
    const entry = groups.get(key) ?? {label:key,count:0,c:0,abs:0,excelAbs:0,excelCount:0};
    entry.count++;
    entry.c+=c;
    entry.abs+=Math.abs(actual.aim-baseline.aim);
    if (Number.isFinite(row.predicted?.aim) && row.wind.dial===wind.dial) {
      entry.excelAbs+=Math.abs(actual.aim-row.predicted.aim);
      entry.excelCount++;
    }
    groups.set(key,entry);
  }
  return [...groups.values()].map(entry=>({...entry,meanC:entry.c/entry.count,mae:entry.abs/entry.count,
    excelMae:entry.excelCount ? entry.excelAbs/entry.excelCount : null}));
}

// Continuous correction in degrees. Wind components are signed in the
// dial frame, with positive longitudinal values for tailwind (VF).
export function windFeatures(input,wind) {
  const side = wind.dial>180 ? -1 : 1;
  const longitudinal = wind.windSide==='VB' ? -1 : 1;
  return [input.wind/9, side*crosswind(input.wind,wind.angle)/9,
    longitudinal*input.wind*Math.cos(radians(wind.angle))/9,
    input.distance/input.normal, input.elevation/20];
}

const mean = values => values.reduce((sum,value)=>sum+value,0)/values.length;
const dot = (a,b) => a.reduce((sum,value,i)=>sum+value*b[i],0);

function fitRidge(rows) {
  const width = rows[0].features.length;
  const center = Array.from({length:width},(_,i)=>mean(rows.map(row=>row.features[i])));
  const scale = center.map((value,i)=>Math.max(.1,Math.sqrt(mean(rows.map(row=>(row.features[i]-value)**2)))));
  const vector = features => [1,...features.map((value,i)=>(value-center[i])/scale[i])];
  const vectors = rows.map(row=>vector(row.features));
  const size = width+1;
  const equations = Array.from({length:size},(_,i)=>Array.from({length:size+1},(_,j)=>
    vectors.reduce((sum,x,k)=>sum+x[i]*(j===size ? rows[k].residual : x[j]),0) +
      (i===j ? (i===0 ? .5 : 4) : 0)));
  // The ridge penalty keeps the system positive definite even if wind
  // components are correlated or one feature is constant in the cohort.
  for (let i=0;i<size;i++) {
    const pivot = equations[i][i];
    for (let j=i;j<=size;j++) equations[i][j]/=pivot;
    for (let row=0;row<size;row++) {
      if (row===i) continue;
      const factor=equations[row][i];
      for (let j=i;j<=size;j++) equations[row][j]-=factor*equations[i][j];
    }
  }
  const weights = equations.map(row=>row[size]);
  const limit = Math.min(.25,.0125*rows.length,Math.max(...rows.map(row=>Math.abs(row.residual))));
  return features => Math.max(-limit,Math.min(limit,dot(weights,vector(features))));
}

function supportFor(rows) {
  const points = rows.map(row=>row.features);
  const min = points[0].map((_,i)=>Math.min(...points.map(point=>point[i])));
  const max = points[0].map((_,i)=>Math.max(...points.map(point=>point[i])));
  const radii = [.25,.25,.25,.08,.15];
  return features => features.every((x,i)=>x>=min[i]-1e-9 && x<=max[i]+1e-9) &&
    points.some(point=>features.reduce((distance,x,i)=>distance+((x-point[i])/radii[i])**2,0)<=1);
}

export const aimModelMinimum = Object.freeze({train:10,validation:4,conditions:6});
const conditionKey = (input,wind) => JSON.stringify([
  input.wind,wind.dial,Math.round(input.distance*2),Math.round(input.elevation*2),
]);

// Read only observations and provenance already captured in Shot History.
function inspectObservation(row,engine) {
  const {input,actual,wind} = row;
  const reject = reason => ({reason});
  if (row.predicted?.kind === 'special') return reject('ผลอ้างอิงจากคลังช็อตสนามพิเศษ');
  if (row.outcome!=='holed' || (row.recording && (!(row.recording.success>0) || row.recording.failure!==0)))
    return reject('รายการไม่ได้ยืนยันผลลงหลุมอย่างเดียว');
  if (!input || !actual || !wind) return reject('ข้อมูลช็อตไม่สมบูรณ์');
  if (!Number.isFinite(input.wind) || input.wind<0 || input.wind>9) return reject('ขาดความเร็วลมที่ใช้ยิง');
  if (!Number.isFinite(input.distance) || input.distance<=0 || !Number.isFinite(input.elevation))
    return reject('ขาดระยะธงหรือความสูง');
  if (!input.club || !Number.isInteger(input.normal) || actual.club!==input.club || actual.normal!==input.normal)
    return reject('Club Profile ขาดหรือต่างจากไม้ที่ใช้จริง');
  if (!Number.isFinite(actual.aim) || actual.aim<0 || actual.aim>=90) return reject('ขาด Actual Aim ที่ใช้ได้');
  if (!Number.isInteger(actual.spin)) return reject('ขาด Spin จริง');
  if (!['left','right'].includes(actual.side)) return reject('ขาดทิศเล็งจริง');
  const bearingConfirmed = wind.source==='manual' || row.recording?.inputSources?.windAngle==='Manual' ||
    row.training?.confirmed===true;
  const dial = actual.windDial ?? (bearingConfirmed ? wind.dial : null);
  const recordedWind = dial==null ? null : manualWind(dial);
  if (!recordedWind) return reject('ยังไม่ยืนยันมุมลมจริง');
  if (!Number.isFinite(wind.dial) || degreesApart(recordedWind.dial,wind.dial)>0.1)
    return reject('มุมลมจริงต่างจากมุมที่ใช้คำนวณช็อต');
  // A C shot can still contain a separately recorded, unadjusted Excel
  // prediction. That prediction is valid for the Excel cohort too.
  const prediction = engine==='c' ? row.cEngine : row.predicted;
  if (!Number.isFinite(prediction?.aim) || (engine==='excel' && !prediction.source))
    return reject(engine==='excel' ? 'ขาด Aim หรือแหล่งสูตร Excel' : 'ขาด Aim จาก C Engine');
  if (prediction.side && prediction.side!==actual.side)
    return reject('ทิศเล็งที่คำนวณต่างจากทิศจริง');
  const at = Date.parse(row.at);
  if (!Number.isFinite(at)) return reject('เวลาในช็อตไม่สมบูรณ์');
  return {input,actual,prediction,recordedWind,at};
}

function observationIdentity(sample) {
  const {at,input,actual,recordedWind} = sample;
  return JSON.stringify([at,input.club,input.normal,input.shot,input.mode,input.distance,
    input.elevation,input.wind,recordedWind.dial,actual.spin,actual.side,actual.aim]);
}

export function inspectWindHistory(shots) {
  const ids = new Set(), measurements = new Set();
  return shots.map(row=>{
    const entry = {id:row.id,at:row.at,club:row.input?.club,normal:row.input?.normal,
      speed:row.input?.wind,spin:row.actual?.spin,aim:row.actual?.aim};
    if (ids.has(row.id)) return {...entry,reason:'รหัสช็อตซ้ำ'};
    ids.add(row.id);
    const excel = inspectObservation(row,'excel'), c = inspectObservation(row,'c');
    const engines = [...(!excel.reason ? ['Excel']:[]),...(!c.reason ? ['C']:[])];
    if (!engines.length) return {...entry,reason:excel.reason===c.reason ? excel.reason :
      `Excel: ${excel.reason} · C: ${c.reason}`};
    const sample = !excel.reason ? excel : c;
    const identity = observationIdentity(sample);
    if (measurements.has(identity)) return {...entry,reason:'ช็อตซ้ำจากเวลาและค่าที่วัด'};
    measurements.add(identity);
    return {...entry,engines,dial:sample.recordedWind.dial};
  });
}

export function recommendWindAim(shots,target,wind,baseline,spin,engine='c',dismissed=new Set()) {
  const excluded = {};
  const rejects = [];
  const reject = (row,reason) => {
    excluded[reason] = (excluded[reason]??0)+1;
    rejects.push({id:row.id,reason});
  };
  const unsupported = (reason,evidence={}) => ({count:0,train:0,validation:0,excluded,rejects,...evidence,reason});
  if (!Number.isInteger(spin) || !['left','right'].includes(baseline?.side) ||
      !Number.isFinite(baseline?.aim) || !wind || !Number.isFinite(target.wind))
    return unsupported('ต้องมี Aim คำนวณ มุมลม ทิศเล็ง และ Spin');
  const matches = [], ids = new Set(), measurements = new Set();
  for (const row of shots) {
    if (ids.has(row.id)) { reject(row,'รหัสช็อตซ้ำ'); continue; }
    ids.add(row.id);
    const sample = inspectObservation(row,engine);
    if (sample.reason) { reject(row,sample.reason); continue; }
    const {input,actual,prediction,recordedWind,at} = sample;
    if ((engine==='excel' && baseline.source!==prediction.source) ||
        (engine==='c' && (prediction.height!==baseline.heightAdjustment || prediction.wind!==baseline.windAdjustment))) {
      reject(row,'ผลมาจากสูตรหรือค่าปรับคนละชุด'); continue;
    }
    if (input.club!==target.club || input.normal!==target.normal || input.shot!==target.shot ||
        input.mode!==target.mode || actual.spin!==spin || actual.side!==baseline.side) {
      reject(row,'ไม้ ระยะไม้ ท่าตี Spin หรือทิศเล็งต่างกัน'); continue;
    }
    const identity = JSON.stringify([at,engine,input.club,input.normal,input.shot,input.mode,input.distance,
      input.elevation,input.wind,recordedWind.dial,actual.spin,actual.side,actual.aim]);
    if (measurements.has(identity)) { reject(row,'ช็อตซ้ำจากเวลาและค่าที่วัด'); continue; }
    measurements.add(identity);
    if (dismissed.has(identity)) { reject(row,'ยกเลิกค่าชดเชยแล้ว'); continue; }
    matches.push({id:row.id,at,key:conditionKey(input,recordedWind),features:windFeatures(input,recordedWind),
      original:prediction.aim,residual:actual.aim-prediction.aim});
  }
  matches.sort((a,b)=>a.at-b.at);
  const count = matches.length;
  if (count<aimModelMinimum.train+aimModelMinimum.validation)
    return unsupported('ช็อตยืนยันยังไม่พอสำหรับฝึกและทดสอบ',{count});
  const split = Math.min(count-aimModelMinimum.validation,Math.max(aimModelMinimum.train,Math.floor(count*.75)));
  const training = matches.slice(0,split);
  const trainedConditions = new Set(training.map(row=>row.key));
  const evidence = {count,train:training.length,conditions:trainedConditions.size};
  if (trainedConditions.size<aimModelMinimum.conditions)
    return unsupported('เงื่อนไขในชุดฝึกยังไม่หลากหลาย',evidence);
  const inSupport = supportFor(training);
  const holdout = matches.slice(split).filter(row=>{
    if (trainedConditions.has(row.key)) { reject(row,'เงื่อนไขทดสอบซ้ำกับชุดฝึก'); return false; }
    if (!inSupport(row.features)) { reject(row,'ช็อตทดสอบอยู่นอกขอบเขตชุดฝึก'); return false; }
    return true;
  });
  evidence.validation=holdout.length;
  if (holdout.length<aimModelMinimum.validation)
    return unsupported('ช็อตทดสอบแยกชุดฝึกในขอบเขตยังไม่พอ',evidence);
  const predict = fitRidge(training);
  // Validate the exact adjustment rule used at inference, including the cap
  // and bounds on Aim. Held-out observations never define coefficients or caps.
  const apply = (original,features) => {
    const correction = predict(features);
    const aim = original+correction;
    return aim>=0 && aim<90 ? aim : original;
  };
  const originalMae = mean(holdout.map(row=>Math.abs(row.residual)));
  const adaptiveMae = mean(holdout.map(row=>Math.abs(row.original+row.residual-apply(row.original,row.features))));
  Object.assign(evidence,{originalMae,adaptiveMae});
  if (originalMae-adaptiveMae<.005 || adaptiveMae>originalMae*.90)
    return unsupported('ผลทดสอบยังไม่ดีขึ้นพอ · ใช้ Aim เดิม',evidence);
  const features = windFeatures(target,wind);
  if (target.wind===0 || !inSupport(features))
    return unsupported('เงื่อนไขปัจจุบันอยู่นอกขอบเขตที่ใช้ค่าชดเชย',evidence);
  const aim = apply(baseline.aim,features);
  return { ...evidence,excluded,rejects,correction:aim-baseline.aim,aim };
}

// User-reported case for review. The bearing and aim direction are unconfirmed.
export const blueLagoon16 = Object.freeze({
  course:'Blue Lagoon Hole 16',distance:219.50,elevation:-6.25,speed:6,club:'1W',normal:302,
  spin:10,caliper:252.51,excelAim:1.49,cAim:1.35,actualAim:1.44,base:.6077,reportedC:.6482,windDial:null,
});
