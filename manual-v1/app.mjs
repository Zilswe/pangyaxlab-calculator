import { calculate, workbookFor } from './calculator.mjs';
import { dialDirection, directionForAngle, pointAngle, quadrantAngle, polar, windFromDirection } from './geometry.mjs';
import { attachInputHistory } from './input-history.mjs';
import { formatPB4 } from './result-format.mjs';

const form = document.querySelector('#shot');
const output = document.querySelector('#result');
const workbooks = new Map();
function loadWorkbook(name) {
  if (!workbooks.has(name)) workbooks.set(name, fetch('./' + name + '.json').then(response => {
    if (!response.ok) throw new Error('Workbook data unavailable');
    return response.json();
  }));
  return workbooks.get(name).catch(() => { workbooks.delete(name); return null; });
}
const numeric = ['normal','power','card','distance','elevation','wind'];
const angleInput = form.elements.angle;
const windOverride = form.elements.windSide;
const windStatus = document.querySelector('#wind-status');
const sideLabels = { VF: 'VF — ลมส่ง', VB: 'VB — ลมต้าน' };
let revision = 0;

async function refreshResult() {
  const current = ++revision;
  if (!form.matches(':valid')) {
    output.textContent = 'กรอกข้อมูลให้ครบและใส่มุม Excel 0–90° (ทศนิยม 1 ตำแหน่ง)';
    return;
  }
  const wind = windFromDirection(direction);
  const data = Object.fromEntries(new FormData(form));
  for (const field of numeric) data[field] = form.elements[field].valueAsNumber;
  data.angle = wind.angle;
  data.windSide = windOverride.value || wind.windSide;
  const name = workbookFor(data);
  if (name && !workbooks.has(name)) output.textContent = 'กำลังโหลดชุดสูตร…';
  const workbook = name ? await loadWorkbook(name) : null;
  if (revision !== current) return;
  if (name && !workbook) { output.textContent = 'โหลดชุดสูตรไม่ได้ โปรดเปิดผ่านเว็บเซิร์ฟเวอร์'; return; }
  const answer = calculate(workbook, data);
  output.textContent = answer.error || [
    `แรงตี ${answer.percent.toFixed(2)}% · Caliper ${answer.power.toFixed(2)}y`,
    `PB/4 ${formatPB4(answer.pb)}`,
    `ค่าชดเชย ${answer.pb.toFixed(3)} PB · ชุดสูตร ${answer.workbook}`,
    answer.aim === undefined ? '' : `ค่าองศาชดเชย Excel ${answer.aim.toFixed(4)}`,
    answer.left === undefined || answer.right === undefined ? '' : `จุดเล็งตามคอลัมน์ Excel <<< ${answer.left.toFixed(1)} / >>> ${answer.right.toFixed(1)}`,
    answer.spin === undefined ? 'Tomahawk ใช้สูตรในชีต CC โดยไม่มีช่อง Spin ที่ตรวจสอบได้' : `Spin ที่สูตรเลือก ${answer.spin}`,
  ].filter(Boolean).join('\n');
}

form.addEventListener('input', event => {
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
  const shot = form.elements.shot.value;
  const values = { normal: 280, power: 298, card: 8, distance: 242.35, elevation: 1.46,
    wind: 5, windSide: '', mode: shot === 'dunk' ? 'normal' : 'power' };
  for (const [key, value] of Object.entries(values)) form.elements[key].value = value;
  updateDirection(1.6);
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
attachInputHistory(form, [...numeric, 'angle']);
