import { dunkTables } from './c-dunk-data.mjs';

const profiles = {'1W':302,'2W':282,'3W':262};
const comparisonTables = dunkTables.map(table => {
  const knots = new Map();
  let previous = -Infinity;
  for (const [flag,c] of table.rows) {
    // The 280 table jumps 193 -> 184 -> 195. Keep the source row in the
    // transcription, but skip the distance reversal instead of guessing 194.
    if (flag < previous) continue;
    previous = flag;
    const group = knots.get(flag) ?? [];
    group.push(c);
    knots.set(flag,group);
  }
  return {...table,points:[...knots].map(([flag,cs]) => [flag,cs.reduce((sum,c)=>sum+c,0)/cs.length])};
});

export function interpolateC(points,x) {
  if (x<points[0][0] || x>points.at(-1)[0]) return null;
  const index = points.findIndex(([flag])=>flag>=x);
  const [right,b] = points[index];
  if (x===right) return b;
  const [left,a] = points[index-1];
  return a+(b-a)*(x-left)/(right-left);
}

export function compareCMethods() {
  return Object.fromEntries(['distance','fraction'].map(method=>{
    let error=0, count=0;
    for (const table of comparisonTables) {
      const other = comparisonTables.find(x=>x!==table);
      for (const [flag,actual] of table.points) {
        // Score both methods on identical rows covered by both lookups.
        const distance = interpolateC(other.points,flag);
        const fraction = interpolateC(other.points,flag*other.normal/table.normal);
        if (distance===null || fraction===null) continue;
        error+=Math.abs(actual-(method==='distance'?distance:fraction));
        count++;
      }
    }
    return [method,{count,mae:error/count}];
  }));
}

export function calculateC({club,normal,shot,mode,distance,elevation,speed,angle,aimSide,heightAdjustment=0,windAdjustment=0}) {
  if (shot!=='dunk' || mode!=='normal' || profiles[club]!==normal)
    return {error:'C Engine รองรับ Dunk Normal ของ 1W 302y, 2W 282y และ 3W 262y'};
  if (!Number.isFinite(distance) || distance<=0) return {error:'กรอกระยะธงจริง'};
  const references = comparisonTables.map(table=>{
    const flag = distance*table.normal/normal;
    return {normal:table.normal,flag,c:interpolateC(table.points,flag)};
  });
  if (references.some(ref=>ref.c===null)) return {error:'ระยะธงเทียบสัดส่วนอยู่นอกช่วงตารางร่วม 274y และ 280y'};
  const base = references.reduce((sum,ref)=>sum+ref.c,0)/references.length;
  if (!Number.isFinite(elevation) || !Number.isFinite(heightAdjustment) || !Number.isFinite(windAdjustment))
    return {error:'ตรวจค่าความสูงและค่าปรับ C'};
  const height = elevation===0 ? 0 : heightAdjustment;
  const final = base+height+windAdjustment;
  if (final<0) return {error:'C Final ต้องไม่ติดลบ'};
  const partial = {base,final,heightAdjustment:height,windAdjustment,references};
  if (!Number.isFinite(angle) || angle<0 || angle>90)
    return {...partial,error:'ต้องมีมุมลมก่อนคำนวณจำนวนช่องและ Aim'};
  if (!Number.isFinite(speed) || speed<0 || speed>9) return {...partial,error:'กรอกลม 0–9m'};
  const squares = final*speed*Math.sin(angle*Math.PI/180);
  const pb = squares/.22;
  const lateral = squares*1.5;
  const aim = Math.atan2(lateral,distance)*180/Math.PI;
  return {...partial,squares,pb,lateral,aim,side:aimSide==='left'||aimSide==='right'?aimSide:null};
}
