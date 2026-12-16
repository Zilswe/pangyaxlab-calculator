import { calculateC } from './c-engine.mjs';
import { manualWind } from './integration.mjs';

const radians = degrees => degrees*Math.PI/180;
const median = values => {
  const sorted = [...values].sort((a,b)=>a-b);
  const mid = Math.floor(sorted.length/2);
  return sorted.length%2 ? sorted[mid] : (sorted[mid-1]+sorted[mid])/2;
};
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
  if (row.outcome!=='holed' || actual.windDial==null ||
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

function adjustedAim(baseline,offset,distance) {
  const lateral = baseline.lateral*(baseline.base+offset)/baseline.base;
  return Math.atan2(lateral,distance)*180/Math.PI;
}

export function recommendWindAim(shots, target, wind, baseline,spin) {
  const inactive = reason => ({count:0,reason});
  if (target.wind<6 || target.wind>9) return inactive('ใช้สูตรเดิมสำหรับลมต่ำกว่า 6m');
  if (baseline?.error || !baseline || !wind || !Number.isInteger(spin) ||
      (baseline.side!=='left' && baseline.side!=='right') || crosswind(target.wind,wind.angle)<1)
    return inactive('Calibration ยังไม่เพียงพอ · ต้องมีมุมลม ทิศเล็ง และ Spin');
  if (baseline.heightAdjustment!==0 || baseline.windAdjustment!==0)
    return inactive('ใช้ค่าปรับ Manual ของ C ตามที่กรอก');
  const days = new Map(), ids = new Set();
  for (const row of shots) {
    if (ids.has(row.id) || row.training?.confirmed!==true ||
        !(row.recording?.success>0) || row.recording.failure!==0) continue;
    ids.add(row.id);
    const sample = observedSample(row);
    if (!sample || sample.c===null) continue;
    const {input,actual,wind:historyWind} = sample;
    if (input.club!==target.club || input.normal!==target.normal || input.shot!==target.shot ||
        input.mode!==target.mode || actual.spin!==spin || actual.side!==baseline.side ||
        historyWind.windSide!==wind.windSide || input.wind<6 || input.wind>9 ||
        Math.abs(input.wind-target.wind)>1 || degreesApart(historyWind.dial,wind.dial)>15 ||
        Math.abs(input.elevation-target.elevation)>2 || Math.abs(input.distance-target.distance)>12) continue;
    const day = new Date(row.at).toISOString().slice(0,10);
    const group = days.get(day) ?? [];
    group.push(sample);
    days.set(day,group);
  }
  const ordered = [...days].sort(([a],[b])=>a.localeCompare(b)).map(([,samples])=>samples);
  const count = ordered.length;
  const insufficient = {count,reason:'Calibration ยังไม่เพียงพอ · ใช้ Aim เดิม'};
  if (count<7) return insufficient;
  const split = Math.max(4,Math.min(count-3,Math.floor(count*.7)));
  const training = ordered.slice(0,split).map(samples=>median(samples.map(s=>s.c-s.baseline.base)));
  const center = median(training);
  const tolerance = Math.max(.02,3*1.4826*median(training.map(v=>Math.abs(v-center))));
  const kept = training.filter(v=>Math.abs(v-center)<=tolerance);
  if (kept.length<4) return insufficient;
  const offset = median(kept);
  if (baseline.base+offset<=0) return insufficient;
  const validations = ordered.slice(split).map(samples=>({
    original:median(samples.map(s=>Math.abs(s.actual.aim-s.baseline.aim))),
    adaptive:median(samples.map(s=>Math.abs(s.actual.aim-adjustedAim(s.baseline,offset,s.input.distance)))),
    allPositive:samples.every(s=>s.baseline.base+offset>0),
  }));
  const mean = field => validations.reduce((sum,day)=>sum+day[field],0)/validations.length;
  const original = mean('original'), adaptive = mean('adaptive');
  const evidence = {count,train:kept.length,validation:validations.length,original,adaptive};
  if (original-adaptive<.005 || adaptive>original*.85 ||
      !validations.every(v=>v.allPositive && v.adaptive<v.original))
    return {...evidence,reason:'Calibration ยังไม่ผ่านชุดทดสอบ · ใช้ Aim เดิม'};
  return {...evidence,offset,aim:adjustedAim(baseline,offset,target.distance)};
}

// User-reported case for review. The bearing and aim direction are unconfirmed.
export const blueLagoon16 = Object.freeze({
  course:'Blue Lagoon Hole 16',distance:219.50,elevation:-6.25,speed:6,club:'1W',normal:302,
  spin:10,caliper:252.51,excelAim:1.49,cAim:1.35,actualAim:1.44,base:.6077,reportedC:.6482,windDial:null,
});
