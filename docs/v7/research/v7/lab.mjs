import {readBallTilt} from '../../wind-reader/v5/ball-tilt.mjs';
import {captureFrame} from '../../wind-reader/v5/capture-frame.mjs';

const $ = id => document.getElementById(id);
const angle=$('tilt-angle'), position=$('line-y'), result=$('result');
let generation=0, activeWorker;

function draw() {
  const guide=$('guide');
  const valid=angle.validity.valid && Number.isFinite(angle.valueAsNumber);
  guide.style.visibility=valid?'visible':'hidden';
  if (!valid) return;
  const rad=angle.valueAsNumber*Math.PI/180, dx=46*Math.cos(rad), dy=46*Math.sin(rad), y=position.valueAsNumber;
  for (const [key,value] of Object.entries({x1:50-dx,y1:y-dy,x2:50+dx,y2:y+dy})) guide.setAttribute(key,value);
}

function cancel() {
  activeWorker?.terminate();
  activeWorker=undefined;
  $('cancel').disabled=true;
}

document.addEventListener('input',()=>{cancel();result.textContent='';});
for (const field of [angle,position]) field.addEventListener('input',draw);
$('photo').addEventListener('change',async () => {
  const token=++generation, file=$('photo').files[0];
  cancel();
  $('post-wind').checked=false;
  $('crop').hidden=true;
  $('pixels').removeAttribute('src');
  $('native').value='';
  $('factor').value='';
  angle.value='';
  position.value='50';
  $('vision').textContent=file?'กำลังอ่านพิกเซล…':'';
  if (!file) return;
  try {
    const start=performance.now();
    const read=await readBallTilt(file,captureFrame);
    if (token!==generation) return;
    if (read.rawCrop) {
      $('pixels').src=read.rawCrop;
      $('crop').hidden=false;
      const {line}=read;
      if (line && line.x2>line.x1) {
        await $('pixels').decode();
        if (token!==generation) return;
        const size=$('pixels').naturalWidth;
        position.value=String(100*(line.y1+(line.y2-line.y1)*(size/2-line.x1)/(line.x2-line.x1))/size);
      }
    }
    angle.value=read.angle==null?'':String(read.angle);
    draw();
    const ms=(performance.now()-start).toFixed(0);
    $('vision').textContent=read.angle==null?`อ่านไม่ได้ (${read.reason}) · ${ms} ms`:
      `${read.angle.toFixed(2)}° · ${read.confidence}/100 · ${ms} ms · เรียก OCR 0 ครั้ง`;
  } catch {
    if (token===generation) $('vision').textContent='เปิดภาพไม่ได้';
  }
});

$('cancel').addEventListener('click',()=>{cancel();result.textContent='ยกเลิกแล้ว';});
$('run').addEventListener('click',()=>{
  cancel();
  try {
    const input=JSON.parse($('shot').value), raw=$('seed').value.trim();
    const controls=raw?JSON.parse(raw):null;
    const seed=controls && {power:controls.powerPercent/100,aim:-controls.aimDegrees*Math.PI/180};
    const tilt=$('native').value===''?{kind:'hud',value:angle.valueAsNumber,
      frame:$('post-wind').checked?'post-wind':null,signedScale:$('factor').valueAsNumber}:
      {kind:'source',value:$('native').valueAsNumber};
    const worker=new Worker('./worker.mjs',{type:'module'});
    activeWorker=worker;
    $('cancel').disabled=false;
    result.textContent='กำลังจำลอง…';
    const start=performance.now();
    worker.onmessage=({data})=>{
      if (activeWorker!==worker) return;
      const {status,reason,caliper,power,aimDegrees,aimYards,spin,miss,method,evaluations}=data;
      result.textContent=reason?`${status} · ${reason}`:[status,`Caliper ${caliper.toFixed(2)}y · Power ${(power*100).toFixed(2)}% · Spin ${spin}`,
        `Aim ${Math.abs(aimDegrees).toFixed(4)}° · ${aimDegrees<0?'ซ้าย':aimDegrees>0?'ขวา':'ตรง'} · ${aimYards==null?'แนวเล็งไม่ตัดระนาบพินด้านหน้า':Math.abs(aimYards).toFixed(3)+'y'}`,
        `Residual ${miss.toFixed(5)}y · ${evaluations} trajectories · ${method} · ${(performance.now()-start).toFixed(0)} ms`].join('\n');
      cancel();
    };
    worker.onerror=()=>{if (activeWorker===worker) {cancel();result.textContent='เปิดตัวจำลองไม่ได้';}};
    worker.postMessage({input,tilt,seed});
  } catch {result.textContent='ตรวจรูปแบบ JSON ของช็อตและค่าเริ่มต้น';}
});
