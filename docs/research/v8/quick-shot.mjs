import {DEFAULT_PLAYER} from './native-flight.mjs';
import {shotPlayer} from './player-context.mjs';

const $=id=>document.getElementById(id);
const summary=$('shot-summary'), output=$('native-cards'), status=$('native-status');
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
let fingerprint, worker, timer, baseKey, baseResult;
const slopeDetails=$('native-slope-comparison'), slopeRun=$('native-slope-run'), slopeResults=$('native-slope-results');
let slopeWorker, slopeRequest, capturedFor;
const captureScope=()=>JSON.stringify([summary.dataset.v8Shot,$('physics-slope').value,profile,hasNativeProfile]);

function clearSlopeExperiment() {
  slopeWorker?.terminate();
  slopeWorker=undefined;
  slopeRequest=undefined;
  slopeRun.disabled=true;
  slopeResults.replaceChildren();
}

function showSlopeExperiment(data) {
  if (data.status!=='Experimental') {slopeResults.textContent=data.reason;return;}
  const heading=document.createElement('p');
  heading.textContent=`Spin ${data.spin} · Power ฐาน ${(data.basePower*100).toFixed(2)}%`;
  const sign=value=>`${value>0?'+':''}${value.toFixed(3)}`;
  const rows=data.rows.map(row=>{
    const block=document.createElement('p');
    const landing=row.atFixedControls;
    const solved=row.solved;
    block.textContent=`สมมติฐาน ${row.sign>0?'+':'−'} · slope-break ${sign(row.nativeSlope)} · `+
      (landing?`คง Power/Aim เดิม: ΔX ${sign(landing.deltaX)}y (ขวา +), ΔZ ${sign(landing.deltaZ)}y (ไกล +) · `:'ไม่พบจุดตัดที่ค่าฐาน · ')+
      (solved?`คำนวณร่วมใหม่: Power ${(100*solved.power).toFixed(2)}% (Δ ${sign(100*(solved.power-data.basePower))} จุดเปอร์เซ็นต์), `+
        `Caliper ${solved.caliper.toFixed(2)}y, Aim ${Math.abs(solved.aimDegrees).toFixed(4)}° ${solved.aimDegrees<0?'← ซ้าย':solved.aimDegrees>0?'ขวา →':'ตรง'}`:row.reason);
    return block;
  });
  slopeResults.replaceChildren(heading,...rows);
}

slopeRun.addEventListener('click',()=>{
  if (!slopeRequest || slopeWorker || capturedFor!==captureScope()) return;
  const scope=capturedFor;
  const owned=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'});
  slopeWorker=owned;
  slopeRun.disabled=true;
  slopeResults.textContent='กำลังจำลองทั้งสองทิศ';
  const finish=()=>{
    owned.terminate();
    if (slopeWorker!==owned) return false;
    slopeWorker=undefined;
    if (capturedFor!==scope || scope!==captureScope()) return false;
    slopeRun.disabled=false;
    return true;
  };
  owned.onmessage=({data})=>{if(finish())showSlopeExperiment(data);};
  owned.onerror=()=>{if(finish())slopeResults.textContent='เปิดตัวจำลองลูกเอียงไม่ได้';};
  owned.postMessage(slopeRequest);
});

function renderCard(row) {
  const card=document.createElement('article');
  card.className='shot-card';
  const lines=[['h3',`Spin ${row.spin}`],['p',`Caliper ${row.caliper.toFixed(1)}y`,'quick-caliper'],
    ['p',`Power ${(row.power*100).toFixed(2)}%`],
    ['p',`Wind Aim ${Math.abs(row.aimDegrees).toFixed(4)}° ${row.aimDegrees<0?'← ซ้าย':row.aimDegrees>0?'ขวา →':'ตรง'}`,'quick-wind'],
    ['p',`Aim Yards ${Math.abs(row.aimYards).toFixed(3)}y`],['p',`Experimental · residual ${row.miss.toFixed(4)}y`,'shot-basis']];
  for (const [tag,text,css] of lines) {
    const node=document.createElement(tag);
    node.textContent=text;
    if (css) node.className=css;
    card.append(node);
  }
  return card;
}

function refresh() {
  const shot=summary.dataset.v8Shot;
  const physicsSlope=$('physics-slope').value.trim();
  const reading=$('final-slope-angle');
  const tilt=reading.value.trim()===''?null:Number(reading.dataset.preciseAngle??reading.value);
  const capture=$('ball-tilt-status').dataset;
  const postWind=capture.stage==='post-wind' && capture.readState==='image' && capturedFor===captureScope();
  const next=JSON.stringify([shot,physicsSlope,profile,hasNativeProfile,tilt,postWind]);
  if (fingerprint===next) return;
  fingerprint=next;
  clearSlopeExperiment();
  const input=shot?{...JSON.parse(shot),physicsSlope:physicsSlope===''?0:Number(physicsSlope)}:null;
  slopeDetails.hidden=input?.shot!=='tomahawk' || input.ps!==1;
  if (!slopeDetails.hidden) slopeResults.textContent='รอภาพหลังเผื่อลมของช็อตเดิมและการ์ด V8';
  const keyForFlight=captureScope();
  const effectivePlayer=input?shotPlayer(input,profile,hasNativeProfile):null;
  if(baseKey!==keyForFlight) {
    // Tilt is a separate input. Never clear or recompute wind-only cards on a
    // post-wind upload, low-confidence reading, or manual angle edit.
    baseKey=keyForFlight;
    baseResult=undefined;
    worker?.terminate();
    output.replaceChildren();
    if (!input) {status.textContent='V8 · รอข้อมูลช็อตครบ';return;}
    status.textContent='V8 · กำลังจำลองและจัดอันดับ Spin';
    const owned=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'});
    worker=owned;
    const finish=data=>{
      owned.terminate();
      if(baseKey!==keyForFlight || worker!==owned) return;
      if(data.status==='Experimental') output.replaceChildren(...[data.best,...data.alternatives].map(renderCard));
      baseResult=data;
      fingerprint=undefined;
      schedule();
    };
    owned.onmessage=({data})=>finish(data);
    owned.onerror=()=>finish({status:'Unsupported',reason:'เปิดตัวจำลองไม่ได้'});
    owned.postMessage({input,player:effectivePlayer});
  }
  if (!baseResult) return;
  if (baseResult.status!=='Experimental') {status.textContent='V8 · '+baseResult.reason;return;}
  const label=baseResult.rangeSource==='equipment inferred'?'ประมาณอุปกรณ์จากระยะรวม':'ใช้ Player Profile';
  status.textContent='V8 SuperSS · Experimental · '+label+(tilt===0?' · สภาพราบ':' · Wind Aim เท่านั้น ยังไม่ชดเชยลูกเอียง');
  if (!slopeDetails.hidden && postWind && Number.isFinite(tilt) && Math.abs(tilt)<90) {
    const flat=baseResult.best;
    slopeRequest={input,player:effectivePlayer,flat,reading:{postWind,degrees:tilt,referenceAimDegrees:flat.aimDegrees}};
    slopeRun.disabled=false;
    slopeResults.textContent='พร้อมเปรียบเทียบสองสมมติฐาน · ไม่ใช้ทับผลเดิม';
  }
}

function schedule() {clearTimeout(timer);timer=setTimeout(refresh,70);}
new MutationObserver(schedule).observe(summary,{attributes:true,attributeFilter:['data-v8-shot']});
$('physics-slope').addEventListener('input',schedule);
$('final-slope-angle').addEventListener('tilt-reading',()=>{
  const capture=$('ball-tilt-status').dataset;
  capturedFor=capture.stage==='post-wind' && capture.readState==='image'?captureScope():undefined;
  schedule();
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
