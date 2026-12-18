import { calculate, workbookFor } from './calculator.mjs';
import { dialDirection, directionForAngle, pointAngle, quadrantAngle, polar, windFromDirection } from './geometry.mjs';
import { attachInputHistory } from './input-history.mjs';
import { formatPB4 } from './result-format.mjs';
import { clubProfileFields, clubReferences, createClubProfiles, currentOneWood, powerShotRange, shotMode, totalToPowerBonus } from './club-profiles.mjs';
import { estimateAim } from './estimated-aim.mjs';
import { attachExperimental } from './experimental-ui.mjs';
import { gaugePowerPercent } from './calibration-metrics.mjs';

const form = document.querySelector('#shot');
const output = document.querySelector('#result');
const aimPanel = document.querySelector('#estimated-aim');
const aimAngle = document.querySelector('#aim-angle');
const aimDirection = document.querySelector('#aim-direction');
const aimLateral = document.querySelector('#aim-lateral');
const aimPB4 = document.querySelector('#aim-pb4');
const aimPower = document.querySelector('#aim-power');
const aimStatus = document.querySelector('#aim-status');
const aimDefault = form.elements.aimSide.options[0];
const workbooks = new Map();
function loadWorkbook(name) {
  if (!workbooks.has(name)) workbooks.set(name, fetch('./' + name + '.json').then(response => {
    if (!response.ok) throw new Error('Workbook data unavailable');
    return response.json();
  }));
  return workbooks.get(name).catch(() => { workbooks.delete(name); return null; });
}
const experimentalPanel = document.querySelector('#experimental');
const updateExperimental = attachExperimental(experimentalPanel, loadWorkbook);
const gaugeYards = document.querySelector('#gauge-yards');
const gaugePercent = document.querySelector('#gauge-percent');

function refreshGaugePower() {
  const percent = gaugePowerPercent(gaugeYards.valueAsNumber, form.elements.normal.valueAsNumber);
  gaugePercent.textContent = percent !== null ? `${percent.toFixed(2)}%` :
    gaugeYards.value || gaugeYards.validity.badInput ? 'กรอกระยะเกจตั้งแต่ 0 ถึงระยะ Normal' : '—';
}

gaugeYards.addEventListener('input', refreshGaugePower);
const numeric = [...clubProfileFields, 'distance', 'elevation', 'wind'];
const shotFields = ['distance', 'elevation', 'wind', 'normal', 'power', 'card'];
const clubInput = form.elements.club;
const shotInput = form.elements.shot;
const referenceStatus = document.querySelector('#club-reference');
const actualStatus = document.querySelector('#actual-profile');
const referenceButton = document.querySelector('#reference');
const currentClubButton = document.querySelector('#current-1w');
let usingReference = false;
const profiles = createClubProfiles({
  getItem: key => window.localStorage.getItem(key),
  setItem: (key, value) => window.localStorage.setItem(key, value),
});
const sourceLabels = {
  '280-8': 'My_ChoppeR Special 280/8', '280-8-woods': 'My_ChoppeR Special 280/8',
  '286-6': 'My_ChoppeR Ultimate 286/6', '302-8': 'My_ChoppeR 302/8',
};

function setFields(values) {
  for (const [key, value] of Object.entries(values)) form.elements[key].value = value;
}
const angleInput = form.elements.angle;
const windOverride = form.elements.windSide;
const windStatus = document.querySelector('#wind-status');
const sideLabels = { VF: 'VF — ลมส่ง', VB: 'VB — ลมต้าน' };
let revision = 0;

function showStatus(message) {
  output.textContent = message;
  aimPanel.hidden = true;
}

function showEstimatedAim(answer, data) {
  const aim = estimateAim(answer.pb, data);
  aimPanel.hidden = !aim;
  if (!aim) return;

  const directionLabel = aim.side === 'left' ? 'ซ้าย' : 'ขวา';
  aimDefault.textContent = aim.calibrationMatch ? 'ซ้าย · ค่าเริ่มต้น #001' : 'ยังไม่ได้เลือก';
  aimAngle.textContent = `${aim.aimDegrees.toFixed(2)}°`;
  aimDirection.textContent = aim.lateralYards === 0 ? 'ตรงพิน' : aim.side ? directionLabel : 'เลือกซ้ายหรือขวา';
  aimLateral.textContent = `${aim.lateralYards.toFixed(1)}y`;
  aimPB4.textContent = formatPB4(answer.pb);
  aimPower.textContent = `${answer.percent.toFixed(2)}%`;
  aimStatus.textContent = usingReference ? 'Estimated · สำหรับชุด Excel ที่เลือกเทียบ' : 'Estimated';
}

async function refreshResult() {
  refreshGaugePower();
  const current = ++revision;
  const wind = windFromDirection(direction);
  const actual = Object.fromEntries(new FormData(form));
  for (const field of numeric) actual[field] = form.elements[field].valueAsNumber;
  actual.power = powerShotRange(actual);
  actual.angle = wind.angle;
  actual.windSide = windOverride.value || wind.windSide;
  const data = usingReference ? { ...actual, ...clubReferences[actual.club] } : actual;
  const name = workbookFor(data);
  updateReference(actual, data, name);
  updateExperimental(actual, !usingReference && !name,
    ['distance', 'elevation', 'wind', 'normal'].every(key => Number.isFinite(actual[key])) && angleInput.validity.valid);
  if (!name) {
    const error = calculate(null, data).error;
    showStatus(!usingReference && data.mode === shotMode(data.shot) ? `Estimated · ${error}` : error);
    return;
  }
  if (shotFields.some(field => !Number.isFinite(data[field])) || !angleInput.validity.valid) {
    showStatus('กรอกข้อมูลให้ครบและใส่มุม Excel 0–90° (ทศนิยม 1 ตำแหน่ง)');
    return;
  }
  if (!workbooks.has(name)) showStatus('กำลังโหลดชุดสูตร…');
  const workbook = await loadWorkbook(name);
  if (revision !== current) return;
  if (!workbook) { showStatus('โหลดชุดสูตรไม่ได้ โปรดเปิดผ่านเว็บเซิร์ฟเวอร์'); return; }
  const answer = calculate(workbook, data);
  if (answer.error) { showStatus(answer.error); return; }
  output.textContent = [
    usingReference ? 'ผลเทียบ Excel · ใช้ระยะของชุดอ้างอิง' : '',
    `แรงตี ${answer.percent.toFixed(2)}% · Caliper ${answer.power.toFixed(2)}y`,
    `PB/4 ${formatPB4(answer.pb)}`,
    `ค่าชดเชย ${answer.pb.toFixed(3)} PB`,
    answer.aim === undefined ? '' : `ค่าองศาชดเชย Excel ${answer.aim.toFixed(4)}`,
    answer.left === undefined || answer.right === undefined ? '' : `จุดเล็งตามคอลัมน์ Excel <<< ${answer.left.toFixed(1)} / >>> ${answer.right.toFixed(1)}`,
    answer.spin === undefined ? 'ชุดสูตรนี้ไม่มีค่า Spin ที่ตรวจสอบได้' : `Spin ที่สูตรเลือก ${answer.spin}`,
  ].filter(Boolean).join('\n');
  showEstimatedAim(answer, data);
}

function updateReference(actual, data, name) {
  const { club, normal, power, card } = actual;
  actualStatus.textContent = [normal, power, card].every(Number.isFinite)
    ? `ไม้จริง ${club} · Normal ${normal}y · Power Shot ${power - card}y + การ์ด ${card}y = ${power}y`
    : `ไม้จริง ${club} · กรอกระยะไม้และโบนัสการ์ด`;
  if (name) {
    referenceStatus.textContent = `โปรไฟล์ Excel · ${sourceLabels[name]} · ${club} · ${data.shot === 'dunk' ? `Normal ${data.normal}y` : `Power Shot ${data.power}y รวมการ์ด +${data.card}y`}`;
    return;
  }
  referenceStatus.textContent = 'ยังไม่มีตารางยืนยันสำหรับค่าที่เลือก ผลเทียบชุด Excel Special จะระบุโปรไฟล์อ้างอิงแยกจากไม้จริง';
}

function setReference(active) {
  usingReference = active;
  referenceButton.setAttribute('aria-pressed', String(active));
  referenceButton.textContent = active ? 'กลับไปใช้ระยะไม้จริง' : 'เทียบชุด Excel Special';
}

form.addEventListener('input', event => {
  if (event.target === gaugeYards || event.target.closest('#calibration-controls')) return;
  const field = event.target.name;
  if (field === 'club') {
    closeHistory();
    setReference(false);
    setFields(profiles.load(clubInput.value));
    currentClubButton.hidden = clubInput.value !== '1W';
  } else if (field === 'shot') {
    form.elements.mode.value = shotMode(shotInput.value);
  } else if (clubProfileFields.includes(field)) {
    setReference(false);
    const values = Object.fromEntries(clubProfileFields.map(name => [name, form.elements[name].value]));
    if (field === 'power') {
      values.powerBonus = totalToPowerBonus(values);
      form.elements.powerBonus.value = Number.isFinite(values.powerBonus) ? values.powerBonus : '';
    }
    const total = powerShotRange(values);
    if (field !== 'power') form.elements.power.value = Number.isFinite(total) ? total : '';
    profiles.save(clubInput.value, values);
  }
  if (event.target === angleInput && angleInput.validity.valid) {
    updateDirection(directionForAngle(editQuadrant, angleInput.valueAsNumber), true);
    return;
  }
  updateWindStatus();
  refreshResult();
});

form.addEventListener('submit', event => {
  event.preventDefault();
  refreshResult();
});
document.querySelector('#example').addEventListener('click', () => {
  const club = clubInput.value;
  const shot = shotInput.value;
  const woodDunk = shot === 'dunk' && club !== '1W';
  const example = woodDunk ? { distance: 182, elevation: 2.2, wind: 4 } : { distance: 242.35, elevation: 1.46, wind: 5 };
  setReference(true);
  setFields({ ...example, windSide: '', mode: shotMode(shot) });
  updateDirection(woodDunk ? 10 : 1.6);
});
referenceButton.addEventListener('click', () => {
  setReference(!usingReference);
  form.elements.mode.value = shotMode(shotInput.value);
  refreshResult();
});
currentClubButton.addEventListener('click', () => {
  setReference(false);
  profiles.save('1W', currentOneWood);
  setFields(profiles.load('1W'));
  refreshResult();
});

const canvas = document.querySelector('#dial');
const context = canvas.getContext('2d');
const range = document.querySelector('#direction');
const degrees = document.querySelector('#degrees');
let direction = 0;
// A typed 0° or 90° is shared by two quadrants. Keep the last dial quadrant while typing.
let editQuadrant = 0;
function draw() {
  context.setTransform(2.12, 0, 0, 2.12, 0, 0);
  context.clearRect(0, 0, 200, 200);
  function line(angle, from, to, color, width) {
    context.strokeStyle = color;
    context.lineWidth = width;
    context.beginPath();
    context.moveTo(...polar(angle, from));
    context.lineTo(...polar(angle, to));
    context.stroke();
  }
  context.font = '8px system-ui';
  context.fillStyle = '#eaf4ed';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  for (let angle = 0; angle < 360; angle += 5) {
    line(angle, angle % 90 === 0 ? 0 : angle % 30 === 0 ? 64 : 72, 79, '#acc9bb', 0.6);
    if (angle % 30 === 0) context.fillText(quadrantAngle(angle) + '°', ...polar(angle, 90));
  }
  line(direction, 0, 77, '#b9efa1', 1.5);
  degrees.textContent = `${direction.toFixed(1)}°`;
}
function updateWindStatus() {
  const wind = windFromDirection(direction);
  const automatic = wind.crosswind ? 'ลมขวาง · ใช้ VF' : sideLabels[wind.windSide];
  windStatus.textContent = windOverride.value
    ? `${sideLabels[windOverride.value]} (กำหนดเอง) · ตามเข็ม ${automatic}`
    : automatic;
}
function updateDirection(value, fromAngleInput = false) {
  direction = dialDirection(value);
  if (!fromAngleInput) {
    editQuadrant = Math.floor(direction / 90);
    angleInput.value = windFromDirection(direction).angle.toFixed(1);
  }
  range.value = direction;
  draw();
  updateWindStatus();
  refreshResult();
}
function readPointer(event) {
  const box = canvas.getBoundingClientRect();
  const x = event.clientX - box.left - box.width / 2;
  const y = event.clientY - box.top - box.height / 2;
  if (Math.hypot(x, y) > 3) updateDirection(pointAngle(x, y));
}
canvas.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  canvas.setPointerCapture(event.pointerId);
  readPointer(event);
});
canvas.addEventListener('pointermove', event => {
  if (canvas.hasPointerCapture(event.pointerId)) readPointer(event);
});
range.addEventListener('input', () => updateDirection(range.valueAsNumber));
draw();
updateWindStatus();
setFields(profiles.load(clubInput.value));
const closeHistory = attachInputHistory(form, [...numeric, 'angle'], input => {
  const club = clubInput.value;
  return club !== '1W' && clubProfileFields.includes(input.name) ? `${club}:${input.name}` : input.name;
});
refreshResult();
