import {localStorage} from '../../scoped-storage.mjs';
import {aimWithRealShots,nullableNumber,realShotEligibility} from './aim-calibration.mjs';
import {createRealShotStore} from './real-shot-store.mjs';

export function createAimCalibrationUI($,{onChange,onUseContext,onTiltCalibration}){
 const store=createRealShotStore(localStorage),contextKey='pangyaxlab.v608.aimContext.v1';
 let snapshot=null,shots=[],readError=null;
 function load(){try{shots=store.load();readError=null;}catch(e){shots=[];readError=e.message;}}
 function saveContext(){try{localStorage.setItem(contextKey,JSON.stringify({course:$('cal-course').value,hole:$('cal-hole').value}));}catch(e){$('cal-storage-status').textContent=e.message;}}
 try{const saved=JSON.parse(localStorage.getItem(contextKey));if(saved){$('cal-course').value=saved.course??'';$('cal-hole').value=saved.hole??'';}}catch{}
 $('aim-calibration-toggle').checked=store.enabled();load();
 const number=id=>nullableNumber($(id).value);
 function current(){return {...snapshot?.context,course:$('cal-course').value,hole:$('cal-hole').value,
  ballTiltReading:nullableNumber($('final-slope-angle').dataset.preciseAngle ?? $('final-slope-angle').value),ballTiltConfirmed:$('cal-tilt-confirmed').checked};}
 function download(data,name){const url=URL.createObjectURL(new Blob([data],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 function update(next){
  snapshot=next;const result=aimWithRealShots(next?.baseline??null,current(),shots,$('aim-calibration-toggle').checked);
  $('aim-correction').textContent=result.original===null?'—':(result.correction>=0?'+':'')+result.correction.toFixed(3);
  $('aim-final').textContent=result.final===null?'—':result.final.toFixed(3);
  $('aim-yards').textContent=result.yards===null?'ไม่ทราบ':result.yards.toFixed(2)+'y';
  $('aim-yards-label').textContent='ระยะเล็งรวมจากพิน · '+(result.yardsStatus==='reported-total'?'ผู้ใช้รายงาน ≈':result.yardsStatus==='Estimated'?'Estimated':'ยังไม่ยืนยัน');
  $('aim-direction').textContent=({left:'ซ้าย',right:'ขวา',center:'ตรงพิน'})[result.direction]??'ยังไม่ยืนยัน';
  const label={off:'OFF · ใช้ Aim Excel เดิม',experimental:'Experimental · '+result.caseId,insufficient:'ข้อมูลที่ตรงเงื่อนไขยังไม่พอ · ใช้ Excel เดิม',conflict:'ผลยิงขัดแย้งกัน · ใช้ Excel เดิม',unavailable:'รอผล Excel ที่ใช้งานได้'}[result.status];
  $('aim-calibration-status').textContent=label+(readError?' · '+readError:'');
  $('aim-yards-note').textContent=(result.yardsAssumption??(result.yardsStatus==='reported-total'?'ระยะรวมจากพินตามผลยิงจริงเฉพาะเงื่อนไขนี้ ไม่ใช่ระยะที่บวกเพิ่ม':''))+
   (result.warnings?.length?' · '+result.warnings.join(' · ')+' · Calibration อาจรวมผลลูกเอียงเดิมอยู่แล้ว อย่าบวก Ball Tilt ซ้ำโดยไม่มีหลักฐาน':'');
  $('cal-comparison').textContent=JSON.stringify(result,null,2);
  $('real-shot-count').textContent='บันทึกในเครื่อง '+shots.length+' รายการ · ยืนยันลงหลุม '+shots.filter(s=>s.result==='holed'&&s.confirmed).length+' รายการ (ไม่ใช่ค่าความแม่นยำ)';
  const list=$('real-shot-list');list.replaceChildren();
  for(const row of shots.slice(-100)){
   const item=document.createElement('article'),info=document.createElement('p');
   const audit=result.audit?.find(a=>a.id===row.id)?.reasons??realShotEligibility(row);
   info.textContent=row.id+' · '+row.context.course+' / '+row.context.hole+' · '+row.context.club+' '+row.context.shot+' · '+(audit.length?audit.join(' / '):'เงื่อนไขตรง; Experimental')+' · '+row.note;
   const button=document.createElement('button');button.type='button';button.textContent='ใช้เงื่อนไขนี้';
   button.onclick=()=>{try{$('cal-course').value=row.context.course;$('cal-hole').value=row.context.hole;saveContext();onUseContext(row.context);}catch(e){$('cal-storage-status').textContent=e.message;}};
   item.append(info,button);list.append(item);
  }
  return result;
 }
 $('aim-calibration-toggle').addEventListener('change',()=>{try{store.setEnabled($('aim-calibration-toggle').checked);onChange();}catch(e){$('aim-calibration-toggle').checked=store.enabled();$('cal-storage-status').textContent=e.message;onChange();}});
 for(const id of ['cal-course','cal-hole'])$(id).addEventListener('input',()=>{$('cal-confirmed').checked=false;saveContext();onChange();});
 // A confirmation belongs to one observation, not every later input state.
 for (const id of ['inputs','advanced-shot-inputs']) {
  for (const event of ['input','change']) $(id).addEventListener(event,()=>{$('cal-confirmed').checked=false;},true);
 }
 function refreshTiltCalibration(){
  if (snapshot) onTiltCalibration?.(update(snapshot));
 }
 $('cal-tilt-confirmed').addEventListener('change',refreshTiltCalibration);
 $('final-slope-angle').addEventListener('tilt-reading',()=>{
  $('cal-tilt-confirmed').checked=false;
  $('cal-confirmed').checked=false;
  refreshTiltCalibration();
 });
 // Capture before the existing importer clears input.value for same-file reuse.
 $('photo').addEventListener('change',()=>{if(!$('photo').files?.[0])return;$('cal-tilt-confirmed').checked=false;$('cal-confirmed').checked=false;$('cal-result').value='unconfirmed';
  for(const id of ['cal-course','cal-hole','cal-actual-aim','cal-actual-yards','cal-actual-spin','cal-actual-caliper','cal-actual-power','cal-note'])$(id).value='';
  $('cal-actual-direction').value='';saveContext();onChange();},true);
 $('save-real-shot').onclick=()=>{
  try{
   const c=current(),b=snapshot?.baseline;
   const row={context:c,calculated:b&&b.status!=='Unsupported'?{...b,precision:'full'}:{},
    actual:{aim:number('cal-actual-aim'),totalSideYards:number('cal-actual-yards'),spin:number('cal-actual-spin'),
     caliper:number('cal-actual-caliper'),power:number('cal-actual-power'),direction:$('cal-actual-direction').value,
     spinConfirmed:number('cal-actual-spin')!==null,ballTilt:c.ballTiltReading,ballTiltConfirmed:c.ballTiltConfirmed,yardsApproximate:true},
    result:$('cal-result').value,confirmed:$('cal-confirmed').checked,note:$('cal-note').value,provenance:'local-user-record'};
   const r=store.save(row);load();$('cal-confirmed').checked=false;$('cal-storage-status').textContent=r.added?'บันทึกแล้ว':'ข้อมูลซ้ำ ไม่เพิ่มจำนวน';onChange();
  }catch(e){$('cal-storage-status').textContent=e.message;}
 };
 $('import-real-shots').onchange=async()=>{try{const f=$('import-real-shots').files[0];if(!f)return;const r=store.merge(await f.text());load();$('cal-storage-status').textContent='Merge เพิ่ม '+r.added+' / ซ้ำ '+r.duplicate+' / รวม '+r.total;onChange();}catch(e){$('cal-storage-status').textContent=e.message;}};
 $('export-real-shots').onclick=()=>{try{download(store.export(),'pangyaxlab-real-shots-private.json');}catch(e){try{download(store.rawExport(),'pangyaxlab-real-shots-raw-backup.json');}catch{$('cal-storage-status').textContent='อ่าน Storage ไม่ได้: '+e.message;}}};
 return {update};
}
