import { calculate, workbookFor } from './calculator.mjs';
import { pointAngle, quadrantAngle, polar } from './geometry.mjs';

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
const numeric = ['normal','power','card','distance','elevation','wind','angle'];
let revision = 0;

form.addEventListener('input', () => {
  revision++;
  output.textContent = 'กดคำนวณเพื่อใช้ข้อมูลล่าสุด';
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  const current = ++revision;
  const data = Object.fromEntries(new FormData(form));
  for (const field of numeric) data[field] = form.elements[field].valueAsNumber;
  const name = workbookFor(data);
  const workbook = name ? await loadWorkbook(name) : null;
  if (revision !== current) return;
  if (name && !workbook) { output.textContent = 'โหลดชุดสูตรไม่ได้ โปรดเปิดผ่านเว็บเซิร์ฟเวอร์'; return; }
  const answer = calculate(workbook, data);
  output.textContent = answer.error || [
    `แรงตี ${answer.percent.toFixed(2)}% · Caliper ${answer.power.toFixed(2)}y`,
    `ค่าชดเชย ${answer.pb.toFixed(3)} PB · ชุดสูตร ${answer.workbook}`,
    answer.aim === undefined ? '' : `ค่าองศาชดเชย Excel ${answer.aim.toFixed(4)}`,
    answer.left === undefined || answer.right === undefined ? '' : `จุดเล็งตามคอลัมน์ Excel <<< ${answer.left.toFixed(1)} / >>> ${answer.right.toFixed(1)}`,
    answer.spin === undefined ? 'Tomahawk ใช้สูตรในชีต CC โดยไม่มีช่อง Spin ที่ตรวจสอบได้' : `Spin ที่สูตรเลือก ${answer.spin}`,
  ].filter(Boolean).join('\n');
});
document.querySelector('#example').addEventListener('click', () => {
  const shot = form.elements.shot.value;
  const values = { normal: 280, power: 298, card: 8, distance: 242.35, elevation: 1.46,
    wind: 5, angle: 1.6, windSide: 'VF', mode: shot === 'dunk' ? 'normal' : 'power' };
  for (const [key, value] of Object.entries(values)) form.elements[key].value = value;
  form.dispatchEvent(new Event('input'));
});

const canvas = document.querySelector('#dial');
const context = canvas.getContext('2d');
const range = document.querySelector('#direction');
const degrees = document.querySelector('#degrees');
let direction = 0;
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
  degrees.textContent = `${direction.toFixed(1)}° · สเกล ${quadrantAngle(direction).toFixed(1)}°`;
}
function setDirection(value) {
  direction = Math.round(value * 10) / 10 % 360;
  range.value = direction;
  draw();
}
function readPointer(event) {
  const box = canvas.getBoundingClientRect();
  const x = event.clientX - box.left - box.width / 2;
  const y = event.clientY - box.top - box.height / 2;
  if (Math.hypot(x, y) > 3) setDirection(pointAngle(x, y));
}
canvas.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  canvas.setPointerCapture(event.pointerId);
  readPointer(event);
});
canvas.addEventListener('pointermove', event => {
  if (canvas.hasPointerCapture(event.pointerId)) readPointer(event);
});
range.addEventListener('input', () => setDirection(range.valueAsNumber));
document.querySelector('#use-angle').addEventListener('click', () => {
  form.elements.angle.value = quadrantAngle(direction).toFixed(1);
  form.dispatchEvent(new Event('input'));
});
draw();
