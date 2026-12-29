import {compareTilt} from './tilt-physics-v2.mjs?v=tilt-v2';

const $ = id => document.getElementById(id);
const angle = $('tilt-reference-angle');
const height = $('tilt-reference-height');
const crop = $('tilt-reference-crop');
const native = $('tilt-v2-native');
const output = $('tilt-v2-output');
const reading = $('final-slope-angle');
const status = $('ball-tilt-status');
const reference = $('tilt-reference');
const controls = $('tilt-reference-controls');
const number = input => input.value.trim() === '' ? NaN : Number(input.value);

function drawLine() {
  const theta = number(angle);
  const run = 46*Math.cos(theta*Math.PI/180);
  const rise = 46*Math.sin(theta*Math.PI/180);
  const y = number(height);
  const line = $('tilt-reference-line');
  const valid = Number.isFinite(theta) && angle.validity.valid;
  line.style.visibility = valid ? 'visible' : 'hidden';
  $('tilt-reference-apply').disabled = !valid;
  if (!valid) return;
  for (const [name,value] of Object.entries({x1:50-run,y1:y-rise,x2:50+run,y2:y+rise})) line.setAttribute(name,value);
}

function invalidate() { output.replaceChildren(); }

$('ball-tilt-card').addEventListener('tilt-crop', ({detail}) => {
  if (!detail.rawCrop) return;
  reference.hidden = controls.hidden = false;
  angle.value = detail.angle == null ? '' : detail.angle.toFixed(4);
  height.value = '50';
  crop.onload = () => {
    const line = detail.line;
    if (line && crop.naturalHeight) {
      const y = line.y1 + (line.y2-line.y1)*(crop.naturalWidth/2-line.x1)/(line.x2-line.x1);
      if (Number.isFinite(y)) height.value = String(y/crop.naturalHeight*100);
    }
    drawLine();
  };
  crop.src = detail.rawCrop;
  drawLine();
});

for (const input of [angle,height]) input.addEventListener('input',drawLine);
$('tilt-reference-apply').addEventListener('click', () => {
  if (!Number.isFinite(number(angle)) || !angle.validity.valid) return;
  reading.value = angle.value;
  reading.dispatchEvent(new Event('input',{bubbles:true}));
  reading.dispatchEvent(new Event('change',{bubbles:true}));
});
reading.addEventListener('tilt-reading', () => {
  invalidate();
  if (!status.textContent) {
    reference.hidden = controls.hidden = true;
    crop.onload = null;
    crop.removeAttribute('src');
    native.value = '';
  }
});
$('shot-summary').addEventListener('tilt-cards',invalidate);
document.addEventListener('input',event => {
  if (event.target !== angle && event.target !== height) invalidate();
});
document.addEventListener('change',event => {
  if (event.target !== angle && event.target !== height) invalidate();
});

function direction(value,digits,unit) {
  const magnitude=Math.abs(value).toFixed(digits);
  return `${magnitude}${unit} ${Number(magnitude)===0?'ตรง':value<0?'← ซ้าย':'ขวา →'}`;
}

$('tilt-v2-run').addEventListener('click', () => {
  invalidate();
  const tiltDegrees = Number(reading.dataset.preciseAngle ?? number(reading));
  const tiltConfirmed = ['manual','image'].includes(status.dataset.readState) && status.dataset.stage !== 'main';
  const panels = [...$('shot-summary').querySelectorAll('[data-tilt-experiment]')].filter(panel => !panel.closest('[hidden]'));
  for (const panel of panels) {
    const {input,spin} = JSON.parse(panel.dataset.tiltExperiment);
    if (!input) continue;
    const card = {...JSON.parse(panel.dataset.cardTilt),spin};
    const physicsSlope = $('physics-slope').value.trim() === '' ? 0 : number($('physics-slope'));
    const models = compareTilt({input:{...input,slope:number($('slope')),physicsSlope},card,tiltDegrees,tiltConfirmed,
      nativeSlope:native.value.trim() === '' ? null : number(native)});
    if (!models) continue;
    const result = document.createElement('p');
    result.style.whiteSpace='pre-line';
    const lines = [`Spin ${spin} · Power ${card.power.toFixed(2)}%`];
    for (const [label,row] of [['Wind Aim · ไม่ชดเชย',models.baseline],['สูตรลูกเอียงเดิม',models.legacy],['SuperSS V2',models.physics]]) {
      const value = row.reason ? `${row.status} · ${row.reason}` :
        `${direction(row.aimDegrees,4,'°')} / ${direction(row.sideYards,3,'y')}`+
        (row.status?` · ${row.status} · เพิ่ม ${direction(row.correctionYards,3,'y')}`:'')+
        (Number.isFinite(row.shiftZ)?` · ΔZ ${row.shiftZ.toFixed(3)}y`:'')+
        (row.opposesUphill?' · ให้ทิศตรงข้ามการชดเชยไปฝั่งสูง ตรวจแกนและสเกลก่อนใช้':'');
      lines.push(`${label} · ${value}`);
    }
    result.textContent=lines.join('\n');
    output.append(result);
  }
  if (!output.childElementCount) output.textContent='ต้องมีการ์ด Physics ที่มี Aim Yards, Power และ Spin จำนวนเต็มก่อนเปรียบเทียบ';
});
