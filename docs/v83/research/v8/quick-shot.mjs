import {localStorage} from '../../scoped-storage.mjs';
import {DEFAULT_PLAYER} from './native-flight.mjs';
import {shotPlayer} from './player-context.mjs';
import {parseSuperSSSlope} from './native-slope-input.mjs';
import {readBallTilt} from '../../wind-reader/v5/ball-tilt.mjs?v=8.3';
import {captureFrame} from '../../wind-reader/v5/capture-frame.mjs';
import {combineSphereFrames} from '../../wind-reader/v5/sphere-slope.mjs';

const $=id=>document.getElementById(id);
const summary=$('shot-summary'), output=$('native-cards'), status=$('native-status');
const legacy=$('legacy-results');
const key='pangyaxlab.v8.player.v1';
const fields=['power','maxSpin','curve','lie','card','psCard','psAuxpart','auxpart','mascot'];
const clubs=['1W','2W','3W'];
const control=id=>$('v8-'+id);
let profile=DEFAULT_PLAYER;
let hasNativeProfile=false;
try {
  const saved=JSON.parse(localStorage.getItem(key)??'null');
  if (saved && !Array.isArray(saved) && typeof saved==='object') {
    profile={...DEFAULT_PLAYER,...saved};
    hasNativeProfile=true;
  }
} catch {}
for (const id of fields) control(id).value=profile[id];
for (const club of clubs) control(club).value=profile.ranges?.[club]??'';
control('rangeMode').value=profile.rangeMode;
let timer,scope,windWorker,slopeWorker,windResult,corrected,confirmedFlat,correctionStatus,fallbackScope;
let sphereReading, sphereGeneration=0, correctionSource, acceptedSphere;
const slopeField=$('native-slope-value'),confirm=$('native-slope-confirm');
const angleField=$('final-slope-angle');
const sphereConfirm=$('sphere-confirm'),sphereStatus=$('sphere-status');
const scopeForShot=()=>JSON.stringify([summary.dataset.v8Shot,$('physics-slope').value,profile,hasNativeProfile]);
function poseForShot() {
  const input=summary.dataset.v8Shot?JSON.parse(summary.dataset.v8Shot):null;
  // Re-selecting legal Spin changes a control, not the captured ground pose.
  if(input) delete input.spin;
  return JSON.stringify([input,$('physics-slope').value,profile,hasNativeProfile]);
}

function invalidateSlope() {
  slopeWorker?.terminate();
  slopeWorker=undefined;
  corrected=correctionStatus=undefined;
  correctionSource=undefined;
  acceptedSphere=undefined;
}

function drawCard(row,windAngle,finalAngle) {
  const card=document.createElement('article');
  card.className='shot-card';
  const angle=value=>Number.isFinite(value)?
    `${Math.abs(value).toFixed(4)}° ${value<0?'← ซ้าย':value>0?'ขวา →':'ตรง'}`:'—';
  for(const [tag,text,css] of [
    ['h3',`Spin ${row.spin}`],
    ['p',`Caliper ${row.caliper.toFixed(1)}y`,'quick-caliper'],
    ['p',`Power ${(row.power*100).toFixed(2)}%`],
    ['p',`Wind Aim ${angle(windAngle)}`,'quick-wind'],
    ['p',`Final Aim ${angle(finalAngle)}`,'quick-final'],
    ['p',`Experimental · residual ${row.miss.toFixed(4)}y`,'shot-basis'],
  ]) {
    const line=document.createElement(tag);
    line.textContent=text;
    if(css) line.className=css;
    card.append(line);
  }
  return card;
}

function draw() {
  if(!windResult) return;
  if(windResult.status!=='Experimental' || corrected?.status==='Unsupported') {
    const failed=windResult.status!=='Experimental'?windResult:corrected;
    output.replaceChildren();
    if(fallbackScope!==scope) {
      fallbackScope=scope;
      legacy.open=true;
    }
    status.textContent='ใช้ Engine สำรอง · SuperSS: '+failed.reason;
    return;
  }
  const withSlope=corrected?.status==='Experimental';
  if(withSlope || fallbackScope===scope) {
    if(fallbackScope===scope) legacy.open=false;
    fallbackScope=undefined;
  }
  const result=withSlope?corrected:windResult;
  const flat=confirmedFlat===scope;
  const notes=[result.rangeSource==='equipment inferred'?'ประมาณอุปกรณ์จากระยะรวม':'ใช้ Player Profile'];
  if(withSlope) notes.push('รวมลมและ Slope ในวิถีเดียว'+(correctionSource==='sphere'?' · 3D จากภาพ · ยังไม่ยืนยันในเกมมือถือ':''));
  else if(correctionStatus) notes.push(correctionStatus);
  else if(flat) notes.push('ยืนยันพื้นราบ');
  else if(angleField.value.trim()!=='') notes.push('องศา HUD ยังแปลงหน่วยไม่ได้ · ใช้ Wind Aim');
  else notes.push('ใช้ Wind Aim จนกว่าจะยืนยัน slope-break');
  output.replaceChildren(...[result.best,...result.alternatives].slice(0,2).map(row=>
    drawCard(row,windResult.windBySpin[row.spin],withSlope||flat?row.aimDegrees:null)));
  status.textContent='SuperSS Native · Experimental · '+notes.join(' · ');
}

function request(input,player,operation) {
  const key=scope;
  const worker=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'});
  if(operation==='wind') windWorker=worker;
  else slopeWorker=worker;
  const finish=data=>{
    worker.terminate();
    if(key!==scopeForShot() || (operation==='wind'?windWorker:slopeWorker)!==worker) return;
    if(operation==='wind') {
      windWorker=undefined;
      windResult=data;
    } else {
      slopeWorker=undefined;
      corrected=data;
      correctionStatus=data.status==='Experimental'?undefined:data.reason+' · ใช้ Wind Aim';
    }
    draw();
  };
  worker.onmessage=({data})=>finish(data);
  worker.onerror=()=>finish({status:'Unsupported',reason:'เปิดตัวจำลองไม่ได้'});
  worker.postMessage({input,player});
}

function currentInput() {
  if(!summary.dataset.v8Shot) return null;
  const slope=$('physics-slope').value.trim();
  return {...JSON.parse(summary.dataset.v8Shot),physicsSlope:slope===''?0:Number(slope)};
}

function refresh() {
  const key=scopeForShot();
  const input=currentInput();
  if(scope!==key) {
    const keep=acceptedSphere?.pose===poseForShot()?acceptedSphere:null;
    scope=key;
    if(fallbackScope) legacy.open=false;
    fallbackScope=undefined;
    windWorker?.terminate();
    windWorker=windResult=confirmedFlat=undefined;
    invalidateSlope();
    slopeField.value='';
    output.replaceChildren();
    if(input) {
      status.textContent='SuperSS · กำลังคำนวณ Wind Aim';
      request(input,shotPlayer(input,profile,hasNativeProfile),'wind');
      if(keep) {
        acceptedSphere=keep;
        correctionSource='sphere';
        correctionStatus='กำลังคำนวณ Slope';
        request({...input,nativeSlope:keep.slope},shotPlayer(input,profile,hasNativeProfile),'slope');
      }
    } else status.textContent='SuperSS · รอข้อมูลช็อตครบ';
  }
  const supported=input && ['1W','2W','3W'].includes(input.club) &&
    ((input.shot==='dunk'&&input.ps===0)||(input.shot==='tomahawk'&&input.ps===1));
  confirm.disabled=!supported || !parseSuperSSSlope(slopeField.value);
  sphereConfirm.disabled=!supported || !sphereReading;
  draw();
}

function schedule() {clearTimeout(timer);timer=setTimeout(refresh,70);}
new MutationObserver(schedule).observe(summary,{attributes:true,attributeFilter:['data-v8-shot']});
$('physics-slope').addEventListener('input',schedule);
angleField.addEventListener('tilt-reading',()=>{
  invalidateSlope();
  slopeField.value='';
  const state=$('ball-tilt-status').dataset;
  const raw=angleField.value.trim();
  confirmedFlat=state.readState==='manual' && raw!=='' && Number(angleField.dataset.preciseAngle??raw)===0?
    scopeForShot():undefined;
  schedule();
});
slopeField.addEventListener('input',()=>{
  invalidateSlope();
  confirmedFlat=undefined;
  refresh();
});
function applySlope(native,source) {
  const input=currentInput();
  if(!input || !native || scope!==scopeForShot()) return;
  invalidateSlope();
  correctionSource=source;
  if(source==='sphere') acceptedSphere={pose:poseForShot(),slope:native.nativeSlope};
  confirmedFlat=undefined;
  legacy.open=false;
  correctionStatus='กำลังคำนวณ Slope';
  draw();
  request({...input,...native},shotPlayer(input,profile,hasNativeProfile),'slope');
}
confirm.addEventListener('click',()=>applySlope(parseSuperSSSlope(slopeField.value),'native'));
sphereConfirm.addEventListener('click',()=>{
  if(sphereReading)applySlope({nativeSlope:sphereReading.nativeSlope},'sphere');
});

function setSphere(reading,message) {
  sphereReading=reading;
  sphereConfirm.disabled=true;
  sphereStatus.textContent=reading?
    message+' · slope-break '+reading.nativeSlope.toFixed(2)+' · Experimental · ยืนยันเฉพาะภาพที่เล็งตรงพิน':message;
  schedule();
}
$('ball-tilt-card').addEventListener('sphere-reading',({detail})=>{
  sphereGeneration++;
  if(detail?.stage==='main') setSphere(detail.sphere,'พบแนวทรงกลมจากภาพหลัก');
  else setSphere(null,detail?'ภาพหลังเผื่อลมไม่มีมุมอ้างอิงที่ยืนยัน · ใช้ Wind Aim':'ยังไม่มีแนวทรงกลมที่ยืนยันได้');
});
for(const type of ['input','change']) $('inputs').addEventListener(type,()=>{
  if(!sphereReading) return;
  sphereGeneration++;
  setSphere(null,'ข้อมูลช็อตเปลี่ยน · ล้างผลทรงกลมเดิม');
});
$('sphere-files').addEventListener('change',async()=>{
  const files=[...$('sphere-files').files];
  $('sphere-files').value='';
  const token=++sphereGeneration,key=scopeForShot();
  invalidateSlope();
  setSphere(null,'กำลังอ่านภาพหลายใบ');
  if(files.length<2 || files.length>4) {setSphere(null,'เลือก 2–4 ภาพของช็อตเดียวกัน');return;}
  if(new Set(files.map(f=>[f.name,f.size,f.lastModified].join(':'))).size!==files.length) {
    setSphere(null,'มีไฟล์ซ้ำในชุดภาพ');return;
  }
  try {
    const frames=[];
    for(const file of files) {
      const r=await readBallTilt(file,captureFrame);
      if(token!==sphereGeneration) return;
      if(key!==scopeForShot()) {setSphere(null,'ข้อมูลช็อตเปลี่ยนระหว่างอ่านภาพ');return;}
      frames.push({sphere:r.sphere,radius:r.centre?.r,preview:r});
    }
    const result=combineSphereFrames(frames);
    if(result) $('ball-tilt-card').dispatchEvent(new CustomEvent('sphere-preview',{
      detail:{...frames[0].preview,sphere:result},
    }));
    setSphere(result,result?'ผลตรงกันจาก '+files.length+' ภาพ':'ภาพไม่สอดคล้องหรือเห็นเส้นไม่ครบ · ใช้ Wind Aim');
  } catch {
    if(token===sphereGeneration) setSphere(null,'อ่านภาพชุดนี้ไม่ได้ · ใช้ Wind Aim');
  }
});
$('native-profile').addEventListener('change',()=>{
  if (![...fields,...clubs].every(id=>control(id).validity.valid) || fields.some(id=>control(id).value==='')) return;
  profile={...Object.fromEntries(fields.map(id=>[id,control(id).valueAsNumber])),
    ranges:Object.fromEntries(clubs.filter(id=>control(id).value!=='').map(id=>[id,control(id).valueAsNumber])),rangeMode:control('rangeMode').value};
  hasNativeProfile=true;
  try {localStorage.setItem(key,JSON.stringify(profile));} catch {}
  schedule();
});
schedule();
