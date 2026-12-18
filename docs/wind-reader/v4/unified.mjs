import {checkTomahawk302} from './tomahawk-302.mjs';
import {calculateAdaptiveShot} from './adaptive-shot.mjs';
import {workbookFor} from './calculator-v1.5/calculator.mjs';
import {estimateAim} from './calculator-v1.5/estimated-aim.mjs';
import {evaluate} from './equations.mjs';
import {excel} from './calculator-v1.5/excel.mjs';

const fail=error=>({result:{error},candidates:[]});
export const modeFor=shot=>['dunk','beam'].includes(shot)?'normal':'power';
export function prepare(v) {
  const {club,shot,mode,normal,distance,elevation,wind,spin,card,powerBonus}=v;
  if(!['1W','2W','3W','6I'].includes(club)||!Number.isInteger(normal)||normal<1||normal>999||
     !(distance>0)||!Number.isFinite(distance)||!Number.isFinite(elevation)||!Number.isFinite(wind))
    return {error:'กรอกไม้ ระยะ Normal ระยะหลุม ความสูง และลมให้ครบ'};
  if(wind<0||wind>9||elevation< -25||elevation>20)return {error:'ข้อมูลนอกช่วงที่สูตรรองรับ'};
  if(!mode||mode!==modeFor(shot)||!['toma','spike','dunk','dunkPower','beam'].includes(shot)||
      (club==='6I')!==(shot==='beam'))return {error:'Unsupported · เลือกช็อตให้ตรงกับไม้และโหมดเกจ'};
  if(spin!==null&&(!Number.isInteger(spin)||spin<0||spin>30))return {error:'Spin ต้องเป็นจำนวนเต็ม 0–30'};
  if(mode==='power'&&![card,powerBonus].every(x=>Number.isInteger(x)&&x>=0&&x<=100))
    return {error:'ตรวจโบนัส Power และการ์ด'};
  if(shot==='dunk' && club==='3W' && normal===252 && spin!==20)
    return {error:'Unsupported · 3W 252y ไม่มีสูตร Spin 0–11 · เปรียบเทียบ 246/262y ได้ด้านล่าง'};
  if(shot==='dunk'&&![20,30].includes(spin)&&club==='2W'&&![260,266,282].includes(normal))
    return {error:'Unsupported · 2W Dunk รองรับ 260y, 266y และ 282y เท่านั้น'};
  if(shot==='dunk'&&![20,30].includes(spin)&&club==='3W'&&![240,246,262].includes(normal))
    return {error:'Unsupported · 3W Dunk รองรับ 240y, 246y และ 262y เท่านั้น'};
  return {...v,power:mode==='power'?normal+powerBonus+card:normal};
}

function graphModel(data,s) {
  const {normal,club,shot,card,powerBonus}=s;
  const spin=s.spin??(shot==='dunk'?11:shot==='beam'?null:shot==='dunkPower'?30:7);
  if(s.mode==='power'&&powerBonus!==10)return [];
  const family=data.models.filter(m=>m.club===club&&m.shot===shot&&m.spin===spin&&
    (s.mode!=='power'||m.card===card));
  if(club==='6I')return normal>=140&&normal<=156&&normal%2===0?family:[];
  const exact=family.filter(m=>m.base===normal);
  if(exact.length>1&&!exact.every(m=>String(m.ids)===String(exact[0].ids)))return exact.filter(m=>m.card===card);
  if(exact.length)return exact.slice(0,1);
  if(club==='1W'&&normal>=230&&normal<=276&&s.elevation>=-20&&s.elevation<=10)
    return family.filter(m=>m.sheet==='BackDoor');
  // Only this family has low same-Spin leave-one-profile-out errors for each wood.
  if(shot!=='toma'||spin!==7||![6,8].includes(card))return [];
  const ordered=family.filter(m=>m.base!=null).sort((a,b)=>a.base-b.base);
  const j=ordered.findIndex(m=>m.base>normal);
  return j>0?ordered.slice(j-1,j+1):[];
}

export async function solve(load,library,values,wind) {
  const s=prepare(values);
  if(s.error||!wind||!['VF','VB'].includes(wind.windSide)||!Number.isFinite(wind.angle)||wind.angle<0||wind.angle>90)
    return fail(s.error||'ตรวจมุมลม');
  const input={...s,angle:wind.angle,windSide:wind.windSide};
  try {
    const old=workbookFor(s);
    if(s.shot==='dunk'&&![20,30].includes(s.spin)&&
      (old||(s.club==='1W'&&s.normal>=280&&s.normal<=302))) {
      const answer=await calculateAdaptiveShot(load,s,wind);
      if(s.spin!==null&&answer.result.spin!==s.spin) {
        const candidates=answer.candidates.filter(c=>c.spin===s.spin);
        return {result:{error:'ไม่มีผลร่วมสำหรับ Spin นี้ · แสดงได้เฉพาะกรณีอ้างอิงที่ตรงกัน'},candidates};
      }
      return answer;
    }
    if(s.shot==='dunk'&&s.club==='3W'&&[246,262].includes(s.normal)&&![20,30].includes(s.spin)){
      const {readWood}=await import('../../manual-v1/v412-three-wood.mjs');
      const row=await readWood(load,s,wind);
      if(!row||s.spin!==null&&s.spin!==row.spin)return fail('นอกช่วงตาราง 3W หรือ Spin ไม่ตรง');
      return {result:{...row,percent:row.excelPercent,source:'3W '+s.normal+'y',level:'Experimental'},candidates:[]};
    }
    if((s.shot==='dunk'&&s.club==='2W'&&[266,282].includes(s.normal)&&![20,30].includes(s.spin)) ||
       (s.shot==='toma'&&s.spin===null&&s.powerBonus===10&&
        ((s.club==='2W'&&[266,282].includes(s.normal))||(s.club==='3W'&&[246,262].includes(s.normal))))){
      const refs=await load('woods');
      const ref=refs.find(m=>m.club===s.club&&m.normal===s.normal&&m.shot===s.shot&&
        (s.mode==='normal'||m.power===s.power));
      if(ref)return {result:woodKnot(ref,input),candidates:[]};
    }
    if(s.shot==='toma'&&old&&s.spin===null){
      // Preserve the established table even if another family has the same gauge.
      const answer=await calculateAdaptiveShot(load,s,wind);
      if(old==='302-8' && answer.result.error){
        const cells=await load(old);
        if(cells)return {result:checkTomahawk302(cells,input),candidates:[]};
      }
      return answer;
    }
    if(s.club==='6I'&&(s.distance<5||s.distance>60))return fail('6I Beam · ระยะนอกช่วง 5–60y');
    const data=await library();
    const models=graphModel(data,s);
    if(!models.length)return fail('Unsupported · ไม่มีตารางสำหรับไม้ ระยะ โบนัส หรือ Spin ชุดนี้');
    const rows=models.map(m=>evaluate(data,m,input));
    let result=rows[0];
    if(rows.length===2){
      if(rows.some(r=>r.spin!==7))return fail('Spin ของชุดอ้างอิงต่างกัน');
      const w=(s.normal-models[0].base)/(models[1].base-models[0].base);
      result={spin:7,source:rows.map(r=>r.source).join(' ↔ ')};
      for(const k of ['percent','caliper','pb'])result[k]=rows[0][k]+w*(rows[1][k]-rows[0][k]);
    }
    if(result.caliper>s.power+.00001)return fail('เกินระยะบนเกจ');
    return {result:{...result,level:rows.length===2?'Experimental · ประมาณระหว่างตาราง':'Experimental · สูตร Excel',
      aim:estimateAim(result.pb,input),familySpin:models[0].spin},candidates:[]};
  } catch(e) {
    return fail(e instanceof RangeError?'ข้อมูลนอกช่วงที่สูตรรองรับ หรือสูตรต้นฉบับคืนข้อผิดพลาด':'โหลดข้อมูลหรือประเมินสูตรไม่ได้');
  }
}

export function woodKnot(m,v){
  const side=v.windSide==='VB'?1:0;
  const read=excel(m.cells,Object.fromEntries([v.distance,v.elevation,v.wind,v.angle,0,0,1]
    .map((x,i)=>['Calculadora!B'+(i+1),x])));
  const [min,max]=m.limits;
  if([v.distance,read('CC!'+m.pins[side])].some(x=>!Number.isFinite(x)||x<min||x>max))throw RangeError('pin');
  const [pb,percent,caliper,spin]=m.outputs[side].map(c=>read('Calculadora!'+c));
  if(![pb,percent,caliper].every(Number.isFinite)||percent<(m.shot==='dunk'?60:80)||percent>100||
      caliper<=0||caliper>v.power+1e-8||(v.spin!==null&&v.spin!==spin)||
      (m.shot==='dunk'&&(!Number.isInteger(spin)||spin<0||spin>11)))throw RangeError('wood');
  return {pb,percent,caliper,spin,source:m.club+' '+m.normal+'y CC '+m.pins[side],level:'Experimental · สูตร Excel',aim:estimateAim(pb,v)};
}

// Suggest only exact wood reference profiles with a complete Spin 7 result.
export async function tomahawkAlternatives(load, library, values, wind) {
  if (values.shot !== 'toma' || prepare(values).error ||
      (values.spin !== null && values.spin !== 7) || values.powerBonus !== 10) return [];
  const data = await library();
  const profiles = data.models.filter(model => model.shot === 'toma' &&
    ['2W','3W'].includes(model.club) && model.spin === 7 &&
    (model.club !== values.club || model.base !== values.normal || model.card !== values.card));
  const options = await Promise.all(profiles.map(async model => {
    const profile = {club:model.club, normal:model.base, card:model.card, spin:model.spin};
    const {result} = await solve(load, () => data, {...values,...profile}, wind);
    return result.error ? null : {profile,result};
  }));
  return options.filter(Boolean).sort((a,b) =>
    Math.abs(a.profile.card-values.card)-Math.abs(b.profile.card-values.card) ||
    Math.abs(a.profile.normal-values.normal)-Math.abs(b.profile.normal-values.normal));
}
