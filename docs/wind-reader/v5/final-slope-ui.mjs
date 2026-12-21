import {finalSlopeCorrection} from './final-slope.mjs';
import {readBallTilt,lateralAngle} from './ball-tilt.mjs?v=6.0.5';
let generation=0;
const $=id=>document.getElementById(id);
const parse=id=>$(id).value.trim()===''?NaN:Number($(id).value);
const storageKey='pangyaxlab.finalSlope.v1';
function saveReading(){
  try {localStorage.setItem(storageKey,JSON.stringify({version:1,angle:$('final-slope-angle').value,current:$('final-slope-current').value,status:$('ball-tilt-status').textContent}));}
  catch {$('ball-tilt-status').textContent+=' · บันทึกสถานะในเบราว์เซอร์ไม่ได้';}
}
function restoreReading(){
  try {const saved=JSON.parse(localStorage.getItem(storageKey));
    if(saved?.version!==1)return;
    for(const [id,value] of [['final-slope-angle',saved.angle],['final-slope-current',saved.current]]) {
      if(typeof value==='string' && (value==='' || Number.isFinite(Number(value))))$(id).value=value;
    }
    $('ball-tilt-status').textContent=(typeof saved.status==='string'?saved.status:'')+' · คืนค่าจากภาพเดิม/ค่าที่บันทึกไว้ ตรวจมุมก่อนยิง';
  }catch {}
}
const side=y=>Math.abs(y)<0.005?'ตรงพิน':(y<0?'ซ้าย ':'ขวา ')+Math.abs(y).toFixed(2)+'y';
function update(){
  const out=$('final-slope-result');
  if ($('final-slope-angle').value.trim()==='') {out.textContent='กรอกองศาหลังเผื่อลมแล้ว';return;}
  if ($('metrics').hidden) {out.textContent='รอผลคำนวณแรงตีเดิมก่อน';return;}
  const result=finalSlopeCorrection({
    club:$('club').value,shot:$('shot').value,ps:parse('ps'),fullRange:parse('clubDistance'),
    powerPercent:Number($('power').dataset.percent),tiltDegrees:parse('final-slope-angle'),
    legacySlope:parse('slope'),currentSideYards:$('final-slope-current').value.trim()===''?null:parse('final-slope-current')
  });
  if(result.status==='unsupported'){out.textContent=result.reason;return;}
  const angle=lateralAngle(result.correctionYards,parse('distance'),$('final-slope-current').value.trim()===''?0:parse('final-slope-current'));
  out.textContent='ระยะที่ปรับเพิ่ม '+side(result.correctionYards)+'\nองศาที่ปรับเพิ่ม (เรขาคณิต) '+(angle===null?'ไม่ทราบ':(angle<0?'ซ้าย ':'ขวา ')+Math.abs(angle).toFixed(3)+'°')+'\nองศาทางเรขาคณิตยังไม่ยืนยันตรงกับสเกลเล็งในเกม'+(result.finalSideYards===null?'':'\nเป้าระยะห่างพินด้านข้างรวม: '+side(result.finalSideYards))+'\n'+result.notes.join(' · ');
}
function reset(){ generation++;$('final-slope-angle').value='';$('final-slope-current').value='';$('ball-tilt-status').textContent='';$('ball-tilt-crop').hidden=true;saveReading();update();}
for(const id of ['final-slope-angle','final-slope-current']) $(id).addEventListener('input',()=>{if(id==='final-slope-angle'){generation++;$('ball-tilt-status').textContent='มุมที่แก้ไขเอง';}saveReading();update();});
$('final-slope-current-sign').addEventListener('click',()=>{const field=$('final-slope-current');const value=parse('final-slope-current');field.value=Number.isFinite(value)?String(-value):'-';saveReading();update();});
$('final-slope-sign').addEventListener('click',()=>{generation++;const a=$('final-slope-angle');const v=parse('final-slope-angle');if(Number.isFinite(v))a.value=String(-v);else a.value='-';$('ball-tilt-status').textContent='มุมที่แก้ไขเอง';saveReading();update();});
$('final-slope-reset').addEventListener('click',reset);
$('photo').addEventListener('change',async()=>{
  const file=$('photo').files[0];if(!file)return;
  reset();const token=generation;
  $('ball-tilt-status').textContent='กำลังอ่านเส้นลูกเอียง';saveReading();
  try {
    const reading=await readBallTilt(file);
    if(token!==generation)return;
    if(reading.crop){$('ball-tilt-crop').src=reading.crop;$('ball-tilt-crop').hidden=false;}
    $('final-slope-angle').value=reading.angle===null?'':reading.angle.toFixed(2);
    $('ball-tilt-status').textContent=reading.angle===null
      ? 'อ่านลูกเอียงไม่ได้ ['+reading.reason+'] · '+reading.confidence+'/100 · กรอกเองได้'
      : 'มุมเส้นในภาพ '+reading.angle.toFixed(2)+'° · '+reading.confidence+'/100 · Experimental · ตรวจทิศและแก้เองได้ ภาพต้องเป็นมุมเล็งสุดท้าย';
    saveReading();update();
  }catch{if(token===generation){$('ball-tilt-status').textContent='อ่านภาพลูกเอียงไม่ได้ · กรอกเองได้';saveReading();update();}}
},true);
$('inputs').addEventListener('input',update,true);
$('inputs').addEventListener('change',update,true);
function reviewDirection(){
  if($('final-slope-angle').value.trim()==='')return;
  $('ball-tilt-status').textContent='ทิศเล็งเปลี่ยนแล้ว · ต้องยืนยันมุมลูกเอียงใหม่ก่อนยิง';
  saveReading();update();
}
for(const id of ['angle','wind-slider','image-axis']) $(id).addEventListener('input',reviewDirection);
for(const id of ['angle-minus','angle-plus']) $(id).addEventListener('click',reviewDirection);
const watch=new MutationObserver(update);
watch.observe($('power'),{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['data-percent']});
watch.observe($('metrics'),{attributes:true,attributeFilter:['hidden']});
restoreReading();update();
