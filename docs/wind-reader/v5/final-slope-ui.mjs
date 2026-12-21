import {finalSlopeCorrection} from './final-slope.mjs';
const $=id=>document.getElementById(id);
const parse=id=>$(id).value.trim()===''?NaN:Number($(id).value);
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
  out.textContent='เผื่อเพิ่ม '+side(result.correctionYards)+(result.finalSideYards===null?'':'\nเป้าระยะห่างพินด้านข้างรวม: '+side(result.finalSideYards))+'\n'+result.notes.join(' · ');
}
function reset(){ $('final-slope-angle').value='';$('final-slope-current').value='';update();}
for(const id of ['final-slope-angle','final-slope-current']) $(id).addEventListener('input',update);
$('final-slope-sign').addEventListener('click',()=>{const a=$('final-slope-angle');const v=parse('final-slope-angle');if(Number.isFinite(v))a.value=String(-v);else a.value='-';update();});
$('final-slope-reset').addEventListener('click',reset);
$('photo').addEventListener('change',()=>{if($('photo').files.length) reset();},true);
$('inputs').addEventListener('input',reset,true);
$('inputs').addEventListener('change',reset,true);
const watch=new MutationObserver(update);
watch.observe($('power'),{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['data-percent']});
watch.observe($('metrics'),{attributes:true,attributeFilter:['hidden']});
update();
