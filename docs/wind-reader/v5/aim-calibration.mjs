// Observations overlay only. Never mutates the Excel result or its equations.
const numeric=['normalRange','effectiveRange','ps','distance','height','wind','angle','lie','slope','screenMultiplier','spinRequest'];
const words=['club','shot','course','hole'];
const outputs=['aimScreen','caliper','percent','spin','pbScreen','hwi'];
export const nullableNumber=v=>v===null||v===undefined||String(v).trim()===''?null:
 (typeof v==='number'||typeof v==='string'?Number(v):NaN);
const text=v=>typeof v==='string'?v.trim().slice(0,2000):'';
const bearing=v=>v===null?null:((v%360)+360)%360;
const name=v=>text(v).normalize('NFKC').toLowerCase().replace(/\s+/g,' ');

export function normalizeRealShot(raw){
 if(!raw||typeof raw!=='object')throw Error('ข้อมูลช็อตไม่ถูกต้อง');
 for(const k of ['context','calculated','actual'])if(!raw[k]||typeof raw[k]!=='object'||Array.isArray(raw[k]))throw Error('ไม่ใช่โครงสร้าง Real Shot Calibration: '+k+' — ไม่แปลงหรือลบข้อมูลเดิม');
 const context=Object.fromEntries(words.map(k=>[k,text(raw.context?.[k])]));
 if(typeof raw.context?.hole==='number'&&Number.isFinite(raw.context.hole))context.hole=String(raw.context.hole);
 for(const k of numeric){context[k]=nullableNumber(raw.context?.[k]);if(context[k]!==null&&!Number.isFinite(context[k]))throw Error('ข้อมูลไม่ใช่ตัวเลข: '+k);}
 if(context.angle!==null&&(context.angle<0||context.angle>360))throw Error('มุมต้องอยู่ระหว่าง 0–360');
 const calculated=Object.fromEntries(outputs.map(k=>[k,nullableNumber(raw.calculated?.[k])]));
 for(const v of Object.values(calculated))if(v!==null&&!Number.isFinite(v))throw Error('ผลคำนวณไม่ถูกต้อง');
 calculated.model=text(raw.calculated?.model);calculated.spinGroup=nullableNumber(raw.calculated?.spinGroup);
 calculated.precision=raw.calculated?.precision==='reported-rounded'?'reported-rounded':'full';
 if(calculated.spinGroup!==null&&!Number.isFinite(calculated.spinGroup))throw Error('Spin Group ไม่ถูกต้อง');
 const actual={};
 for(const k of ['aim','totalSideYards','spin','caliper','power','ballTilt']){actual[k]=nullableNumber(raw.actual?.[k]);if(actual[k]!==null&&!Number.isFinite(actual[k]))throw Error('ผลยิงจริงไม่ถูกต้อง: '+k);}
 if(actual.totalSideYards!==null&&actual.totalSideYards<0)throw Error('ระยะเล็งรวมเป็นขนาดระยะบวก ใช้ช่องทิศเล็งแยก');
 if(actual.spin!==null&&(!Number.isInteger(actual.spin)||actual.spin<0||actual.spin>30))throw Error('Actual Spin ต้องเป็นจำนวนเต็ม 0–30');
 actual.direction=['left','right','center'].includes(raw.actual?.direction)?raw.actual.direction:null;
 actual.yardsApproximate=raw.actual?.yardsApproximate!==false;
 actual.ballTiltConfirmed=raw.actual?.ballTiltConfirmed===true&&actual.ballTilt!==null;
 actual.spinConfirmed=raw.actual?.spinConfirmed===true&&actual.spin!==null;
 const reportedCorrection=nullableNumber(raw.reportedCorrection),successCount=nullableNumber(raw.successCount);
 if(reportedCorrection!==null&&!Number.isFinite(reportedCorrection))throw Error('Correction ที่รายงานไม่ถูกต้อง');
 if(successCount!==null&&(!Number.isInteger(successCount)||successCount<0))throw Error('จำนวนผลยิงไม่ถูกต้อง; ไม่ทราบให้เว้นว่าง');
 return {id:text(raw.id),recordedAt:text(raw.recordedAt),observedAt:text(raw.observedAt)||null,
  result:['holed','missed','unconfirmed'].includes(raw.result)?raw.result:'unconfirmed',confirmed:raw.confirmed===true,
  context,calculated,actual,note:text(raw.note),provenance:text(raw.provenance)||'local-user-record',
  reportedCorrection,successCount};
}

export function realShotEligibility(row){
 const reasons=[];
 if(row.result!=='holed'||!row.confirmed)reasons.push('ยังไม่ได้ยืนยันว่าลงหลุม');
 for(const k of words)if(!row.context[k])reasons.push('ไม่ทราบ '+k);
 for(const k of numeric.filter(k=>k!=='spinRequest'))if(!Number.isFinite(row.context[k]))reasons.push('ไม่ทราบ '+k);
 if(!(row.context.distance>0)||!(row.context.effectiveRange>0)||!(row.context.screenMultiplier>0))reasons.push('ระยะหรือสเกลไม่ถูกต้อง');
 if(![0,1,2].includes(row.context.ps))reasons.push('ไม่ทราบโหมด PS');
 if(!row.calculated.model||!Number.isFinite(row.calculated.aimScreen))reasons.push('ไม่มี Aim/สูตรฐานที่บันทึก');
 if(!Number.isFinite(row.actual.aim))reasons.push('ไม่ทราบ Actual Aim');
 if(row.actual.spin!==null&&row.actual.spin>21)reasons.push('Actual Spin เกิน Max Spin 21');
 return reasons;
}

export function matchRealShot(row,current,baseline){
 const reasons=realShotEligibility(row);
 for(const k of words)if(name(row.context[k])!==name(current[k]))reasons.push('เงื่อนไขต่าง: '+k);
 for(const k of numeric){
  const a=k==='angle'?bearing(row.context[k]):row.context[k];const b=k==='angle'?bearing(current[k]):nullableNumber(current[k]);
  if(a!==b)reasons.push('เงื่อนไขต่าง: '+k);
 }
 if(row.calculated.model!==baseline.model)reasons.push('สูตรฐานต่างจากผลยิงจริง');
 for(const k of outputs){
  const a=row.calculated[k],b=baseline[k];if(a===null)continue;
  const tolerance=row.calculated.precision==='reported-rounded'?(k==='caliper'||k==='percent'?0.005000001:0.000500001):1e-8;
  if(!Number.isFinite(b)||Math.abs(a-b)>tolerance)reasons.push('ผลฐานต่าง: '+k);
 }
 if(row.calculated.spinGroup!==null&&row.calculated.spinGroup!==baseline.spinGroup)reasons.push('Spin Group ต่าง');
 if(row.actual.caliper!==null&&Math.abs(row.actual.caliper-baseline.caliper)>0.005)reasons.push('Caliper ที่ใช้จริงต่างจากสูตรฐาน — ยังไม่แยกผลต่อ Aim');
 if(row.actual.ballTiltConfirmed){
  if(!current.ballTiltConfirmed||row.actual.ballTilt===null||row.actual.ballTilt!==nullableNumber(current.ballTiltReading))reasons.push('Ball Tilt ที่ยืนยันแล้วไม่ตรงกัน');
 }else if(current.ballTiltConfirmed&&nullableNumber(current.ballTiltReading)!==null)reasons.push('ยืนยัน Ball Tilt ปัจจุบันแล้ว แต่ไม่ทราบมุมของช็อตอ้างอิง — ยังยืนยันว่าเงื่อนไขตรงกันไม่ได้');
 return [...new Set(reasons)];
}

export function aimWithRealShots(baseline,current,shots,enabled=false){
 const original=baseline?.aimScreen;
 if(baseline?.status==='Unsupported'||!Number.isFinite(original))return {status:'unavailable',original:null,correction:0,final:null,yards:null,direction:null,reasons:['ไม่มีผลฐานที่ใช้งานได้']};
 const audit=shots.map(row=>({row,reasons:matchRealShot(row,current,baseline)}));
 const matches=audit.filter(r=>!r.reasons.length).map(r=>r.row);
 const last=matches.toSorted((a,b)=>Number(a.actual.totalSideYards!==null)-Number(b.actual.totalSideYards!==null)).at(-1);
 // Conflicting confirmed targets must not be averaged or silently replaced.
 const conflict=last&&matches.some(r=>Math.abs(r.actual.aim-last.actual.aim)>0.000000001||
  (r.actual.totalSideYards!==null&&last.actual.totalSideYards!==null&&r.actual.totalSideYards!==last.actual.totalSideYards)||
  (r.actual.direction!==null&&last.actual.direction!==null&&r.actual.direction!==last.actual.direction));
 const selected=conflict?null:last;
 const active=Boolean(enabled&&selected);
 const final=active?selected.actual.aim:original;
 let yards=null,yardsStatus='unavailable',yardsAssumption=null;
 if(selected&&selected.actual.totalSideYards!==null&&Math.abs(final-selected.actual.aim)<1e-9){
  yards=selected.actual.totalSideYards;yardsStatus='reported-total';
 }else if(Number.isFinite(current.distance)&&current.distance>0&&Math.abs(final)<90){
  // A visible hypothesis, not an established conversion of workbook units.
  yards=current.distance*Math.abs(Math.tan(final*Math.PI/180));yardsStatus='Estimated';
  yardsAssumption='สมมติ Aim Excel เป็นองศาเรขาคณิต ยังไม่ยืนยันสเกลเกม';
 }
 return {status:!enabled?'off':conflict?'conflict':selected?'experimental':'insufficient',
  original,correction:active?final-original:0,final,yards,yardsStatus,yardsAssumption,
  direction:active?selected.actual.direction:null,caseId:active?selected.id:null,matchedCase:selected?.id??null,
  observedAim:selected?.actual.aim??null,observedTotalYards:selected?.actual.totalSideYards??null,
  warnings:active?['Experimental เฉพาะเงื่อนไขที่ตรงกัน ไม่ยืนยันสาเหตุของความคลาดเคลื่อน',
    ...(selected.actual.spinConfirmed?['อ้างอิง Actual Spin '+selected.actual.spin+' ที่บันทึกไว้ ต้องตรวจว่าช็อตใหม่ใช้ค่าเดียวกัน']:[]),
    ...(!selected.actual.spinConfirmed?['Actual Spin ยังไม่ยืนยัน']:[]),
    ...(!selected.actual.ballTiltConfirmed?['Ball Tilt ยังไม่ยืนยัน; Slope input 0 ไม่ได้ยืนยันว่าลูกไม่เอียง']:[])]:[],
  reasons:conflict?['ผลยืนยันในเงื่อนไขเดียวกันขัดแย้งกัน ใช้ Excel เดิม']:audit.flatMap(r=>r.reasons),
  audit:audit.map(r=>({id:r.row.id,reasons:r.reasons}))};
}

export function realShotFingerprint(row){
 const calculated=Object.fromEntries(outputs.map(k=>[k,row.calculated[k]===null?null:Number(row.calculated[k].toFixed(k==='caliper'||k==='percent'?2:3))]));
 return JSON.stringify({context:{...row.context,course:name(row.context.course),hole:name(row.context.hole),angle:bearing(row.context.angle)},
  calculated:{...calculated,model:row.calculated.model,spinGroup:row.calculated.spinGroup},actual:row.actual,result:row.result,confirmed:row.confirmed});
}
