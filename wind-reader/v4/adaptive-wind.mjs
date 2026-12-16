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

// A correction belongs to its recorded engine and shot context. Use raw
// calculated Aim from the record, never the previously adjusted Aim.
export function recommendWindAim(shots,target,wind,baseline,spin,engine='c',dismissed=new Set()) {
  const excluded = {};
  const reject = reason => { excluded[reason] = (excluded[reason]??0)+1; };
  const empty = reason => ({count:0,excluded,reason});
  if (!Number.isInteger(spin) || !['left','right'].includes(baseline?.side) ||
      !Number.isFinite(baseline?.aim) || !wind)
    return empty('ยังคำนวณชดเชยไม่ได้ · ต้องมี Aim คำนวณ มุมลม ทิศเล็ง และ Spin');
  const matches = [], ids = new Set(), measurements = new Set();
  for (const row of shots) {
    if (ids.has(row.id)) { reject('รหัสช็อตซ้ำ'); continue; }
    ids.add(row.id);
    if (row.outcome!=='holed' || (row.recording && (!(row.recording.success>0) || row.recording.failure!==0))) {
      reject('รายการไม่ได้ยืนยันผลลงหลุมอย่างเดียว'); continue;
    }
    const {input,actual} = row;
    const prediction = engine==='c' ? row.cEngine : !row.cEngine ? row.predicted : null;
    if (!Number.isFinite(prediction?.aim) || (engine==='excel' && baseline.source!==prediction.source) ||
        (engine==='c' && (prediction.height!==baseline.heightAdjustment || prediction.wind!==baseline.windAdjustment))) {
      reject('ไม่มี Aim คำนวณจากสูตรเดียวกัน'); continue;
    }
    if (!Number.isFinite(actual.aim) || actual.aim<0 || actual.aim>=90 ||
        !['left','right'].includes(actual.side) || !Number.isInteger(actual.spin)) {
      reject('ขาด Actual Aim ทิศเล็งจริง หรือ Spin จริง'); continue;
    }
    if (actual.club!==input.club || actual.normal!==input.normal) {
      reject('ไม้ที่ใช้จริงต่างจากไม้ที่คำนวณ'); continue;
    }
    const dial = actual.windDial ?? ((row.wind.source==='manual' || row.training?.confirmed) ? row.wind.dial : null);
    const recordedWind = dial==null ? null : manualWind(dial);
    if (!recordedWind) { reject('ยังไม่ยืนยันมุมลมจริง'); continue; }
    if (degreesApart(recordedWind.dial,row.wind.dial)>0.1) {
      reject('มุมลมจริงต่างจากมุมที่ใช้คำนวณช็อต'); continue;
    }
    if (input.club!==target.club || input.normal!==target.normal || input.shot!==target.shot ||
        input.mode!==target.mode || actual.spin!==spin || actual.side!==baseline.side ||
        (prediction.side && prediction.side!==actual.side)) {
      reject('ไม้ ระยะไม้ ท่าตี Spin หรือทิศเล็งต่างกัน'); continue;
    }
    const angleDiff = degreesApart(recordedWind.dial,wind.dial);
    const heightDiff = Math.abs(input.elevation-target.elevation);
    const distanceDiff = Math.abs(input.distance-target.distance);
    if (input.wind!==target.wind || recordedWind.windSide!==wind.windSide || angleDiff>15 ||
        Math.sign(input.elevation)!==Math.sign(target.elevation) || heightDiff>2 || distanceDiff>12) {
      reject('แรงลม มุมลม ความสูง หรือระยะธงไม่ตรงช่วง'); continue;
    }
    const at = Date.parse(row.at);
    if (!Number.isFinite(at)) { reject('เวลาในประวัติช็อตไม่ถูกต้อง'); continue; }
    const identity = JSON.stringify([at,engine,input.club,input.normal,input.shot,input.mode,input.distance,
      input.elevation,input.wind,recordedWind.dial,actual.spin,actual.side,actual.aim]);
    if (measurements.has(identity)) { reject('ช็อตซ้ำจากเวลาและค่าที่วัด'); continue; }
    measurements.add(identity);
    if (dismissed.has(identity)) { reject('ยกเลิกค่าชดเชยแล้ว'); continue; }
    const correction = (Math.round(actual.aim*100)-Math.round(prediction.aim*100))/100;
    matches.push({identity,at,correction,distance:angleDiff/15+heightDiff/2+distanceDiff/12});
  }
  matches.sort((a,b)=>a.distance-b.distance || b.at-a.at);
  const nearest = matches[0];
  if (!nearest) return empty('รอผลลงหลุมที่ยืนยันและตรงเงื่อนไข');
  const evidence = {count:matches.length,excluded,identities:matches.map(m=>m.identity)};
  if (nearest.correction===0) return {...evidence,reason:'Actual Aim ตรงกับค่าคำนวณที่ความละเอียด 0.01°'};
  const aim = (Math.round(baseline.aim*100)+Math.round(nearest.correction*100))/100;
  if (aim<0 || aim>=90) return {...evidence,reason:'ค่าชดเชยอยู่นอกช่วง Aim ที่ใช้ได้'};
  return {...evidence,correction:nearest.correction,aim};
}

// User-reported case for review. The bearing and aim direction are unconfirmed.
export const blueLagoon16 = Object.freeze({
  course:'Blue Lagoon Hole 16',distance:219.50,elevation:-6.25,speed:6,club:'1W',normal:302,
  spin:10,caliper:252.51,excelAim:1.49,cAim:1.35,actualAim:1.44,base:.6077,reportedC:.6482,windDial:null,
});
