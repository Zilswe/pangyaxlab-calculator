import {localStorage} from '../../scoped-storage.mjs';
import {finalSlopeCorrection} from './final-slope.mjs?v=6.1.7';
import {readBallTilt,sideToAimDegrees} from './ball-tilt.mjs?v=8.3.1';
import {sphereOverlay} from './sphere-slope.mjs?v=8.3.1';

import {captureFrame} from './capture-frame.mjs?v=ocr1810';

const $ = id => document.getElementById(id);
const parse = id => $(id).value.trim() === '' ? NaN : Number($(id).dataset.preciseAngle ?? $(id).value);
const storageKey = 'pangyaxlab.finalSlope.v1';
const fields = ['final-slope-angle','final-slope-current','final-slope-power'];
const measuredId = 'final-slope-measured';
const scopeFields = ['club','shot','ps','clubDistance','distance','height','wind','angle','slope','lie','lieValue',
  'actualSpin','spin','resolution','screenMultiplier','engine-mode','physics-slope','final-slope-power'];
let measuredScope;
let generation = 0;
let cropReading;

function drawCropGuides() {
  const draw=(id,values)=>{
    const line=$(id);
    line.style.visibility=values?'visible':'hidden';
    if(values) for(const [name,value] of Object.entries(values)) line.setAttribute(name,value);
  };
  const size=cropReading?.cropSize;
  const detected=cropReading?.line;
  const angle=parse(fields[0]);
  const referenceY=size?100*cropReading.referenceY/size:50;
  draw('tilt-level-line',size?{x1:10,y1:referenceY,x2:90,y2:referenceY}:null);
  draw('tilt-detected-line',size&&detected?Object.fromEntries(Object.entries(detected).map(([key,value])=>[key,100*value/size])):null);
  const curve=$('tilt-sphere-line');
  const centre=cropReading?.centre;
  curve.setAttribute('points',size&&centre&&cropReading.sphere?sphereOverlay(cropReading.sphere)
    .map(({x,y})=>[100*(centre.x+x*centre.r)/size,100*(centre.y+y*centre.r)/size].join(',')).join(' '):'');
  const radians=angle*Math.PI/180;
  const dx=38*Math.cos(radians),dy=38*Math.sin(radians);
  draw('tilt-manual-line',size&&Number.isFinite(angle)&&$('ball-tilt-status').dataset.readState==='manual'?
    {x1:50-dx,y1:referenceY-dy,x2:50+dx,y2:referenceY+dy}:null);
}

function showBallCrop(reading) {
  if(!reading?.crop) return;
  cropReading=reading;
  $('ball-tilt-crop').src=reading.crop;
  $('ball-tilt-figure').hidden=false;
  $('ball-tilt-legend').hidden=!reading.cropSize;
  drawCropGuides();
}
$('ball-tilt-card').addEventListener('sphere-preview',({detail})=>showBallCrop(detail));

function measuredKey() {
  return JSON.stringify([...scopeFields.map(id=>$(id).value),Math.abs(parse(fields[0])),$('physics-slope-confirmed').checked]);
}

function clearMeasured() {
  $(measuredId).value = '';
  measuredScope = undefined;
}

function saveReading() {
  try {
    localStorage.setItem(storageKey,JSON.stringify({
      version:1,angle:$(fields[0]).value,preciseAngle:$(fields[0]).dataset.preciseAngle,current:$(fields[1]).value,power:$(fields[2]).value,
      status:$('ball-tilt-status').textContent,
    }));
  } catch {
    $('ball-tilt-status').textContent += ' · บันทึกในเบราว์เซอร์ไม่ได้';
  }
}

function restoreReading() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved?.version !== 1) return;
    [saved.angle,saved.current,saved.power].forEach((value,i) => {
      if (typeof value === 'string' && (value === '' || Number.isFinite(Number(value)))) $(fields[i]).value = value;
    });
    const field=$(fields[0]);
    if (field.value) {
      const stored=Number(saved.preciseAngle);
      const value=typeof saved.preciseAngle==='string' && Number.isFinite(stored) &&
        stored.toFixed(2)===field.value ? stored : Number(field.value);
      field.dataset.preciseAngle=String(value);
      field.value=value.toFixed(2);
      $('ball-tilt-status').dataset.readState='restored';
      $('ball-tilt-status').textContent = 'คืนค่าจากภาพเดิมหรือค่าที่บันทึกไว้ · ตรวจแนวเล็งก่อนใช้';
    }
  } catch { /* A damaged draft must not block manual entry. */ }
}

function directional(value,digits,unit) {
  if (!Number.isFinite(value)) return '—';
  const magnitude = Math.abs(value).toFixed(digits);
  const direction = Number(magnitude) === 0 ? 'ตรง' : value < 0 ? '← ซ้าย' : 'ขวา →';
  return magnitude + unit + ' ' + direction;
}

function renderCardTilts(tilt) {
  const capture=$('ball-tilt-status').dataset;
  const scope=JSON.parse($('final-slope-result').dataset.shotContext ?? '{}');
  const ready=Number.isFinite(tilt)&&capture.stage!=='main'&&capture.readState!=='review'&&capture.readState!=='restored';
  for(const panel of $('shot-summary').querySelectorAll('[data-card-tilt]')) {
    const info=JSON.parse(panel.dataset.cardTilt);
    const select=panel.parentElement.querySelector('[data-tilt-spin]');
    panel.hidden=false;
    panel.replaceChildren();
    select.hidden=true;
    const line=(text,large=false)=>{
      const node=document.createElement('p');
      node.textContent=text;
      if(large)node.className='quick-final';
      panel.append(node);
    };
    if(!ready) {
      line('รอยืนยันลูกเอียง');
      continue;
    }
    const distance=parse('distance');
    const result=finalSlopeCorrection({
      club:$('club').value,shot:$('shot').value,ps:parse('ps'),fullRange:parse('clubDistance'),
      powerPercent:info.power,tiltDegrees:tilt,
      legacySlope:tilt===0?0:scope.physicsSlope || ($('physics-slope-confirmed').checked?parse('physics-slope'):0) || parse('slope'),
      currentSideYards:info.yards,
      measuredCorrectionYards:measuredScope?.spin===Number(select.dataset.tiltSpin)&&Number.isFinite(parse(measuredId))?parse(measuredId):null,
    });
    if(result.status==='unsupported') {
      line('Unsupported · ใช้ Wind Aim');
      select.hidden=false;
      continue;
    }
    const status=tilt===0?'พื้นราบ':({estimated:'Estimated',experimental:'Experimental',manual:'Manual'}[result.status]);
    line(status+' · Tilt '+directional(result.correctionYards,2,'y')+' / '+directional(sideToAimDegrees(result.correctionYards,distance),4,'°'));
    line('Final Aim');
    line(directional(sideToAimDegrees(result.finalSideYards,distance),4,'°'),true);
    line('Aim Yards '+directional(result.finalSideYards,2,'y'));
  }
}

function update() {
  drawCropGuides();
  $('final-slope-confirm').disabled = !Number.isFinite(parse(fields[0]));
  const out = $('final-slope-result');
  const context = JSON.parse(out.dataset.shotContext ?? '{}');
  if (measuredScope && (measuredScope.key!==measuredKey() ||
      (context.source==='Physics' && Number.isInteger(context.spin) && context.spin!==measuredScope.spin))) clearMeasured();
  const measuredCorrectionYards = $(measuredId).value.trim() === '' ? null : parse(measuredId);
  const tilt = parse(fields[0]);
  const base = $(fields[1]).value.trim() === '' ? context.yards ?? null : parse(fields[1]);
  const distance = parse('distance');
  const manualPower = $(fields[2]).value.trim() !== '';
  const power = manualPower ? parse(fields[2]) : context.power ?? NaN;
  const notes = $('ball-tilt-notes');
  let correction = null;
  let finalYards = null;
  let message;

  if ($(fields[0]).value.trim() === '') {
    message = $('ball-tilt-status').dataset.readState === 'failed'
      ? 'อ่านมุมจากภาพไม่ได้ · กรอกองศาเองหลังเผื่อลม'
      : 'กรอกองศาหลังเผื่อลมเพื่อเพิ่มค่าชดเชย';
    notes.textContent = '';
  } else {
    const result = finalSlopeCorrection({
      club:$('club').value,shot:$('shot').value,ps:parse('ps'),fullRange:parse('clubDistance'),
      powerPercent:power,tiltDegrees:tilt,measuredCorrectionYards,
      legacySlope:tilt === 0 ? 0 : context.physicsSlope || parse('slope'),currentSideYards:base,
    });
    if (result.status === 'unsupported') {
      message = 'Unsupported · ' + result.reason + (!Number.isFinite(power) && Number.isFinite(tilt) && result.reason.startsWith('ต้องมีระยะไม้')
        ? ' · กรอก Power เองได้ในรายละเอียด' : '');
      notes.textContent = '';
    } else {
      correction = result.correctionYards;
      finalYards = result.finalSideYards;
      message = tilt === 0 ? 'พื้นราบ · ใช้แนวเล็งเดิม'
        : ({experimental:'Experimental',estimated:'Estimated',manual:'Manual · ระยะที่วัดเอง'}[result.status])+' · ชดเชยไปด้านสูง';
      notes.textContent = result.notes.join(' · ') +
        (tilt === 0 || result.status==='manual' || !Number.isFinite(power) ? '' : ' · Power ' + power.toFixed(2) + '% จาก ' + (manualPower ? 'ค่าที่กรอกเอง' : context.source));
    }
  }

  const reading=$('ball-tilt-status').dataset;
  if (reading.stage==='main'||reading.readState==='review'||reading.readState==='restored') {
    correction=finalYards=null;
    message='รอยืนยันมุมหลังเผื่อลม · อ่านภาพแยกหรือกรอกมุมเอง';
  }
  if (Number.isFinite(finalYards) && !Number.isFinite(parse(fields[1])) && context.source === 'Physics') {
    message += $('spin-cards').childElementCount && !measuredScope
      ? ' · ค่ารวมแยกตามการ์ด Spin'
      : ' · ฐาน Aim Yards จาก Physics Experimental'+(Number.isInteger(context.spin)?' · Spin '+context.spin:'');
  }
  if (base === null) {
    message += context.source === 'Excel'
      ? ' · Aim Excel ยังไม่ยืนยันหน่วย · เลือกการ์ด Physics หรือกรอกระยะด้านข้างเดิมเป็นหลา'
      : ' · เลือกการ์ด Physics หรือกรอกระยะด้านข้างเดิมเป็นหลา';
  }
  if (!Number.isFinite(distance) || distance <= 0) message += ' · กรอกระยะถึงหลุมเพื่อแสดงองศา';
  if ($('ball-tilt-status').dataset.readState === 'review') message += ' · ยืนยันมุมลูกเอียงอีกครั้งหลังเปลี่ยนแนวเล็ง';

  $('tilt-yards').textContent = directional(correction,2,'y');
  $('tilt-aim').textContent = directional(sideToAimDegrees(correction,distance),4,'°');
  $('tilt-final-yards').textContent = directional(finalYards,2,'y');
  $('tilt-final-aim').textContent = directional(sideToAimDegrees(finalYards,distance),4,'°');
  out.textContent = message;
  $('tilt-image-warning').textContent = $('ball-tilt-status').dataset.readState === 'failed'
    ? 'อ่านเส้นเขียวไม่ได้ · ใช้ Wind Aim เดิม กรอกมุมเองได้' : '';
  renderCardTilts(tilt);
}

function notifyReading() {
  $(fields[0]).dispatchEvent(new Event('tilt-reading'));
}

function recordAngleEdit(label = 'มุมที่แก้ไขเอง') {
  generation++;
  $('ball-tilt-status').dataset.readState = 'manual';
  $('ball-tilt-status').dataset.stage = 'manual';
  $('ball-tilt-status').textContent = label;
  $('ball-tilt-card').dispatchEvent(new CustomEvent('sphere-reading',{detail:null}));
  notifyReading();
  saveReading();
  update();
}

$('final-slope-confirm').addEventListener('click', () => {
  if (!Number.isFinite(parse(fields[0]))) return;
  const status=$('ball-tilt-status');
  status.dataset.readState='confirmed';
  status.textContent='ยืนยันมุมเดิมแล้ว';
  saveReading();
  update();
});
$('final-slope-flat').addEventListener('click', () => {
  clearMeasured();
  $(fields[0]).value = '0.00';
  $(fields[0]).dataset.preciseAngle = '0';
  recordAngleEdit('ยืนยันพื้นราบ 0°');
});

for (const id of fields) $(id).addEventListener('input', () => {
  if (id === fields[0]) {
    delete $(id).dataset.preciseAngle;
    recordAngleEdit();
  }
  else { saveReading(); update(); }
});

// Keep free typing intact; format committed numbers without rounding the input used by the model.
$(fields[0]).addEventListener('change', () => {
  const field=$(fields[0]);
  const value=parse(fields[0]);
  if (!Number.isFinite(value)) return;
  field.dataset.preciseAngle=String(value);
  field.value=value.toFixed(2);
  saveReading();
  update();
});

function changeSign(id, sign) {
  const value = parse(id);
  if ($(id).dataset.preciseAngle !== undefined && Number.isFinite(value)) {
    const next = sign * Math.abs(value);
    $(id).dataset.preciseAngle = String(next);
    $(id).value = next.toFixed(2);
  } else {
    $(id).value = Number.isFinite(value) ? String(sign * Math.abs(value)) : sign < 0 ? '-' : '';
  }
}
for (const [button,sign] of [['final-slope-left',-1],['final-slope-right',1]]) {
  $(button).addEventListener('click', () => { changeSign(fields[0],sign); recordAngleEdit(); });
}
$('final-slope-sign').addEventListener('click', () => {
  changeSign(fields[0],$(fields[0]).value.trim().startsWith('-') ? 1 : -1);
  recordAngleEdit();
});
$('final-slope-current-sign').addEventListener('click', () => {
  changeSign(fields[1],$(fields[1]).value.trim().startsWith('-') ? 1 : -1);
  saveReading();
  update();
});
for (const [button,delta] of [['final-slope-less',-0.05],['final-slope-more',0.05]]) {
  $(button).addEventListener('click', () => {
    const sign = $(fields[0]).value.trim().startsWith('-') ? -1 : 1;
    const amount = Math.abs(parse(fields[0])) || 0;
    const next=sign*Math.max(0,Math.min(89.9,amount+delta));
    const field=$(fields[0]);
    if (field.dataset.preciseAngle!==undefined) {
      field.dataset.preciseAngle=String(next);
      field.value=next.toFixed(2);
    } else {
      field.value=String(Number(next.toFixed(10)));
    }
    recordAngleEdit();
  });
}

function clearReading(newImage = false) {
  generation++;
  clearMeasured();
  $(fields[0]).value = '';
  delete $(fields[0]).dataset.preciseAngle;
  if (newImage) {
    $(fields[1]).value = '';
    $(fields[2]).value = '';
    delete $('final-slope-result').dataset.shotContext;
  }
  const status = $('ball-tilt-status');
  status.textContent = '';
  delete status.dataset.readState;
  delete status.dataset.stage;
  cropReading=undefined;
  $('ball-tilt-figure').hidden=$('ball-tilt-legend').hidden=true;
  $('ball-tilt-crop').removeAttribute('src');
  $('ball-tilt-card').dispatchEvent(new CustomEvent('sphere-reading',{detail:null}));
  notifyReading();
  saveReading();
  update();
}

$('final-slope-reset').addEventListener('click', () => clearReading());
async function readTiltCapture(input, replacesShot) {
  const file = input.files[0];
  if (!file) return;
  clearReading(replacesShot);
  if (!replacesShot) input.value='';

  const token = generation;
  const status = $('ball-tilt-status');
  status.textContent = 'กำลังอ่านเส้นลูกเอียง';
  try {
    const start=performance.now();
    const reading = await readBallTilt(file,captureFrame);
    if (token !== generation) return;
    showBallCrop(reading);
    const angleField=$(fields[0]);
    angleField.value = reading.angle === null ? '' : reading.angle.toFixed(2);
    if (reading.angle!==null) angleField.dataset.preciseAngle=String(reading.angle);
    else delete angleField.dataset.preciseAngle;
    status.dataset.elapsed=String(performance.now()-start);
    status.dataset.stage=replacesShot?'main':'post-wind';
    status.dataset.readState = reading.angle === null ? 'failed' : 'image';
    if(!replacesShot)$('quick-capture').open=false;
    status.textContent = reading.angle === null
      ? 'อ่านไม่ได้ [' + reading.reason + '] · ' + reading.confidence + '/100'
      : (replacesShot ? 'มุมเส้นในภาพหลัก ' : 'มุมเส้นหลังเผื่อลม ') + reading.angle.toFixed(2) + '°'+(reading.angle===0?' · พื้นราบ':'')+' · ' + reading.confidence + '/100 · Experimental';
  } catch {
    if (token !== generation) return;
    status.dataset.readState = 'failed';
    status.textContent = 'อ่านภาพลูกเอียงไม่ได้ · กรอกเองได้';
  }
  notifyReading();
  $('ball-tilt-card').dispatchEvent(new CustomEvent('sphere-reading',{detail:cropReading?.sphere?{
    sphere:cropReading.sphere,radius:cropReading.centre.r,stage:status.dataset.stage,
  }:null}));
  saveReading();
  update();
}
$('tilt-photo').addEventListener('capture-pending',()=>clearReading());
for (const [id,replacesShot] of [['photo',true],['tilt-photo',false]]) {
  $(id).addEventListener('change',()=>readTiltCapture($(id),replacesShot),true);
}

function reviewDirection() {
  if ($(fields[0]).value.trim() === '' && !cropReading?.sphere) return;
  $('ball-tilt-status').dataset.readState = 'review';
  notifyReading();
  saveReading();
  update();
}
for (const id of ['angle','wind-slider','image-axis']) $(id).addEventListener('input',reviewDirection);
for (const id of ['angle-minus','angle-plus']) $(id).addEventListener('click',reviewDirection);
$(measuredId).addEventListener('input', () => {
  const context = JSON.parse($('final-slope-result').dataset.shotContext ?? '{}');
  measuredScope = $(measuredId).value ? {key:measuredKey(),spin:context.spin ?? null} : undefined;
  update();
});
$('final-slope-result').addEventListener('tilt-context',update);
$('shot-summary').addEventListener('tilt-cards',update);
restoreReading();
update();
