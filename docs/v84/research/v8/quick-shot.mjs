import {localStorage} from '../../scoped-storage.mjs';
import {DEFAULT_PLAYER,ironProfileRange,supportsNativeShot} from './native-flight.mjs?v=8.4';
import {extendedSpinLimit,shotPlayer} from './player-context.mjs?v=8.4';
import {parseSuperSSSlope} from './native-slope-input.mjs';
import {readBallTilt} from '../../wind-reader/v5/ball-tilt.mjs?v=8.3.1';
import {captureFrame} from '../../wind-reader/v5/capture-frame.mjs';
import {createRealAnalyzer} from '../../wind-reader/real-regression.mjs?v=6.1.8';
import {combineSphereFrames} from '../../wind-reader/v5/sphere-slope.mjs?v=8.3.1';

const $=id=>document.getElementById(id);
const summary=$('shot-summary'), output=$('native-cards'), status=$('native-status');
const legacy=$('legacy-results');
const key='pangyaxlab.v8.player.v1';
const fields=['power','maxSpin','curve','lie','card','psCard','psAuxpart','auxpart','mascot'];
const clubs=['1W','2W','3W','6I'];
const control=id=>$('v8-'+id);
let profile=DEFAULT_PLAYER;
let hasNativeProfile=false;
let defaultIronFields=['power','maxSpin'];
try {
  const saved=JSON.parse(localStorage.getItem(key)??'null');
  if (saved && !Array.isArray(saved) && typeof saved==='object') {
    profile={...DEFAULT_PLAYER,...saved};
    defaultIronFields=defaultIronFields.filter(field=>!Object.hasOwn(saved,field));
    hasNativeProfile=true;
  }
} catch {}
for (const id of fields) control(id).value=profile[id];
for (const club of clubs) control(club).value=profile.ranges?.[club]??DEFAULT_PLAYER.ranges[club]??'';
control('rangeMode').value=profile.rangeMode;
function exposeNativeProfile() {
  const node=$('native-profile');
  node.dataset.extendedSpinLimit=String(extendedSpinLimit(profile));
  node.dataset.ironNormal=String(ironProfileRange(profile,0));
  node.dataset.ironPS1=String(ironProfileRange(profile,1));
  node.dispatchEvent(new Event('native-profile-update'));
}
exposeNativeProfile();

let timer,scope,windWorker,slopeWorker,windResult,corrected,confirmedFlat,correctionStatus,fallbackScope;
let sphereReading, sphereGeneration=0, correctionSource, acceptedSphere;
const slopeField=$('native-slope-value'),confirm=$('native-slope-confirm');
const angleField=$('final-slope-angle');
const sphereConfirm=$('sphere-confirm'),sphereStatus=$('sphere-status'),sphereBar=$('sphere-bar');
const readFrameWind=createRealAnalyzer({adaptive:true,gameHud:true,recoverRingArrow:true,loadImage:captureFrame});
const scopeForShot=()=>JSON.stringify([summary.dataset.v8Shot,$('physics-slope').value,profile,hasNativeProfile]);
// The capture generation changes only when the image/aim reference is
// replaced or rejected. OCR, club/profile edits and Spin change the solve.
const poseForShot=()=>sphereGeneration;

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
    ['p',`Power ${(row.power*100).toFixed(2)}%`,'quick-power'],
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
  const withSlope=corrected?.status==='Experimental';
  const hasWind=windResult.status==='Experimental';
  const input=currentInput();
  const {club,shot}=input??{};
  const iron=club==='6I';
  let ironProfileNote='';
  if(iron) {
    const player=shotPlayer(input,profile,hasNativeProfile);
    const defaults=defaultIronFields.map(field=>field==='power'?'Power Slot '+DEFAULT_PLAYER.power:'Max Spin '+DEFAULT_PLAYER.maxSpin);
    ironProfileNote='Power Slot '+player.power+' · Max Spin '+player.maxSpin;
    if(defaults.length) ironProfileNote+=' · ใช้ค่าเริ่มต้น '+defaults.join(' / ')+' เพราะยังไม่ได้บันทึก';
    if(player.maxSpin!==profile.maxSpin) ironProfileNote+=' · จำกัด Spin ตามโปรไฟล์ชุดไม้';
  }
  if((!hasWind && !(iron && withSlope)) || corrected?.status==='Unsupported') {
    const failed=iron && corrected?.status==='Unsupported'?corrected:!hasWind?windResult:corrected;
    output.replaceChildren();
    if(fallbackScope!==scope) {
      fallbackScope=scope;
      legacy.open=true;
    }
    status.textContent='ใช้ Engine สำรอง · SuperSS: '+[failed.reason,ironProfileNote].filter(Boolean).join(' · ');
    return;
  }
  if(withSlope || fallbackScope===scope) {
    if(fallbackScope===scope) legacy.open=false;
    fallbackScope=undefined;
  }
  const result=withSlope?corrected:windResult;
  const flat=confirmedFlat===scope;
  const notes=[result.rangeSource==='equipment inferred'?'ประมาณอุปกรณ์จากระยะรวม':'ใช้ Player Profile'];
  if(withSlope) {
    notes.push('รวมลมและ Slope ในวิถีเดียว'+(correctionSource==='sphere'?' · 3D จากภาพ · ยังไม่ยืนยันในเกมมือถือ':''));
    if(iron && !hasWind) notes.push('พื้นราบไม่พบคำตอบ');
  } else if(correctionStatus) notes.push(correctionStatus);
  else if(flat) notes.push('ยืนยันพื้นราบ');
  else if(angleField.value.trim()!=='') notes.push('องศา HUD ยังแปลงหน่วยไม่ได้ · ใช้ Wind Aim');
  else notes.push('ใช้ Wind Aim จนกว่าจะยืนยัน slope-break');
  output.replaceChildren(...[result.best,...result.alternatives].slice(0,2).map(row=>
    drawCard(row,windResult.windBySpin?.[row.spin],withSlope||flat?row.aimDegrees:null)));
  if(shot==='cobra' && [result.best,...result.alternatives].some(row=>row.power<.8)) {
    notes.push('Cobra ต่ำกว่า 80% · ยังไม่ยืนยันว่าเกมมือถือกดได้');
  }
  if(ironProfileNote) notes.push(ironProfileNote);
  status.textContent='SuperSS Native · Experimental · '+notes.join(' · ');
}

function request(input,player,operation) {
  const key=scope;
  const worker=new Worker(new URL('./worker.mjs?v=8.4.1',import.meta.url),{type:'module'});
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
    } else {
      acceptedSphere=keep;
      status.textContent='SuperSS · รอข้อมูลช็อตครบ';
    }
  }
  const supported=input && supportsNativeShot(input);
  confirm.disabled=!supported || !parseSuperSSSlope(slopeField.value);
  const sphereConfirmed=acceptedSphere?.pose===poseForShot();
  sphereConfirm.disabled=!supported || !sphereReading || sphereConfirmed;
  sphereConfirm.textContent=sphereConfirmed?'✓ ยืนยันภาพตรงพินแล้ว':'ยืนยันภาพเล็งตรงพิน 3D';
  sphereBar.dataset.state=sphereConfirmed?'confirmed':sphereConfirm.disabled?'waiting':'ready';
  draw();
}

function schedule() {clearTimeout(timer);timer=setTimeout(refresh,70);}
new MutationObserver(schedule).observe(summary,{attributes:true,attributeFilter:['data-v8-shot']});
$('physics-slope').addEventListener('input',schedule);
angleField.addEventListener('tilt-reading',()=>{
  if(acceptedSphere) return;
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
  if(!input || !native) return;
  invalidateSlope();
  correctionSource=source;
  if(source==='sphere') acceptedSphere={pose:poseForShot(),slope:native.nativeSlope};
  confirmedFlat=undefined;
  legacy.open=false;
  correctionStatus='กำลังคำนวณ Slope';
  draw();
  request({...input,...native},shotPlayer(input,profile,hasNativeProfile),'slope');
  refresh();
}
confirm.addEventListener('click',()=>{
  const native=parseSuperSSSlope(slopeField.value);
  refresh();
  if(!confirm.disabled && native) applySlope(native,'native');
});
sphereConfirm.addEventListener('click',()=>{
  refresh();
  if(sphereReading && !sphereConfirm.disabled) applySlope({nativeSlope:sphereReading.nativeSlope},'sphere');
});

function setSphere(reading,message) {
  sphereReading=reading;
  sphereConfirm.disabled=true;
  sphereBar.dataset.state='waiting';
  sphereStatus.textContent=reading?message+' · slope-break '+reading.nativeSlope.toFixed(2):message;
  schedule();
}
$('ball-tilt-card').addEventListener('sphere-reading',({detail})=>{
  sphereGeneration++;
  invalidateSlope();
  if(detail?.stage==='main') setSphere(detail.sphere,'อ่าน 3D ได้');
  else setSphere(null,detail?'ภาพหลังเผื่อลม · ใช้ Wind Aim':'ยังไม่มีผลอ่าน 3D');
  draw();
});
$('sphere-files').addEventListener('change',async()=>{
  const files=[...$('sphere-files').files];
  $('sphere-files').value='';
  const token=++sphereGeneration;
  invalidateSlope();
  setSphere(null,'กำลังอ่านภาพหลายใบ');
  draw();
  if(files.length<2 || files.length>4) {setSphere(null,'เลือก 2–4 ภาพของช็อตเดียวกัน');return;}
  if(new Set(files.map(f=>[f.name,f.size,f.lastModified].join(':'))).size!==files.length) {
    setSphere(null,'มีไฟล์ซ้ำในชุดภาพ');return;
  }
  try {
    const frames=[];
    for(const file of files) {
      const [r,wind]=await Promise.all([readBallTilt(file,captureFrame),readFrameWind(file)]);
      if(token!==sphereGeneration) return;
      if(wind.status!=='Returned Angle' || !Number.isFinite(wind.currentAngle)) {
        setSphere(null,'ตรวจทิศหน้าปัดลมในชุดภาพไม่ได้ · ใช้ภาพเดียว');
        return;
      }
      frames.push({sphere:r.sphere,points:r.sphereCandidates,radius:r.centre?.r,preview:r,bearing:wind.currentAngle});
    }
    // The HUD arrow rotates with the view. A generous pixel-measurement
    // tolerance rejects conflicting frames; the user still confirms the pin reference.
    if(frames.some((frame,i)=>frames.slice(i+1).some(other=>
      Math.abs((frame.bearing-other.bearing+540)%360-180)>2))) {
      setSphere(null,'ทิศหน้าปัดลมต่างกัน · ใช้ภาพช็อตเดียวกันที่เล็งตรงพิน');
      return;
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
  profile={...profile,...Object.fromEntries(fields.map(id=>[id,control(id).valueAsNumber])),
    ranges:Object.fromEntries(clubs.filter(id=>control(id).value!=='').map(id=>[id,control(id).valueAsNumber])),rangeMode:control('rangeMode').value};
  hasNativeProfile=true;
  defaultIronFields=[];
  try {localStorage.setItem(key,JSON.stringify(profile));} catch {}
  exposeNativeProfile();
  schedule();
});
schedule();
