import {normalizeRealShot,realShotFingerprint} from './aim-calibration.mjs';
export const REAL_SHOT_KEY='pangyaxlab.v608.realShots.v1';
export const AIM_SETTINGS_KEY='pangyaxlab.v608.aimSettings.v1';
export function createRealShotStore(storage){
 const load=()=>{
  const raw=storage.getItem(REAL_SHOT_KEY);if(raw===null)return [];
  const data=JSON.parse(raw);if(data?.version!==1||!Array.isArray(data.shots))throw Error('ข้อมูล Real Shot เดิมอ่านไม่ได้ — เก็บไว้ ไม่เขียนทับ');
  return data.shots.map(normalizeRealShot);
 };
 const merge=raw=>{
  const data=typeof raw==='string'?JSON.parse(raw):raw;
  if(data?.version!==1||!Array.isArray(data.shots))throw Error('ไฟล์ Real Shot JSON ไม่ถูกต้อง');
  if(data.schema&&data.schema!=='pangyaxlab.realShotCalibration')throw Error('คนละรูปแบบประวัติ — ไม่เขียนทับหรือแปลง History เดิม');
  const existing=load(),next=[...existing],ids=new Set(next.map(r=>r.id)),prints=new Set(next.map(realShotFingerprint));let duplicate=0;
  // Normalize all rows before any write, so a bad import cannot partially replace data.
  for(const row of data.shots.map(normalizeRealShot)){
   const fp=realShotFingerprint(row);if(prints.has(fp)){duplicate++;continue;}
   let id=row.id||globalThis.crypto.randomUUID(),suffix=1,original=id;
   while(ids.has(id))id=original+'-import-'+suffix++;
   next.push({...row,id,recordedAt:row.recordedAt||new Date().toISOString()});ids.add(id);prints.add(fp);
  }
  storage.setItem(REAL_SHOT_KEY,JSON.stringify({version:1,shots:next}));return {added:next.length-existing.length,duplicate,total:next.length};
 };
 return {load,merge,save:row=>merge({version:1,shots:[row]}),
  export:()=>JSON.stringify({schema:'pangyaxlab.realShotCalibration',version:1,shots:load()},null,2),
  rawExport:()=>storage.getItem(REAL_SHOT_KEY)??'{"version":1,"shots":[]}',
  enabled:()=>{try{return JSON.parse(storage.getItem(AIM_SETTINGS_KEY))?.enabled===true;}catch{return false;}},
  setEnabled:enabled=>storage.setItem(AIM_SETTINGS_KEY,JSON.stringify({version:1,enabled:enabled===true}))};
}
