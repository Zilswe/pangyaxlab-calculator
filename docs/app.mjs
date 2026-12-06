import { PROFILE, CASE_001, solve, windVector } from './physics.mjs';

const form = document.querySelector('#calculator');
const fields = form.elements;
const dial = document.querySelector('#dial');
const needle = document.querySelector('#needle');
const canvas = document.querySelector('#trajectory');
const storageKey = 'pangyaxlab.profile.v1';
const angle360 = angle => ((angle % 360) + 360) % 360;
const setText = (id, content) => { document.getElementById(id).textContent = content; };
let graph;

function fill(values) {
  for (const [name, value] of Object.entries(values)) fields[name].value = value;
}

function read(defaults) {
  return Object.fromEntries(Object.entries(defaults).map(([name, value]) =>
    [name, typeof value === 'number' ? fields[name].valueAsNumber : fields[name].value.trim()]));
}

function loadProfile() {
  fill(PROFILE);
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (!saved) return;
    for (const [name, original] of Object.entries(PROFILE)) {
      if (typeof saved[name] !== typeof original) continue;
      fields[name].value = saved[name];
      if (!fields[name].validity.valid || (name === 'character' && !saved[name].trim())) {
        fields[name].value = original;
      }
    }
  } catch {
    // Safari may disable storage for some browsing contexts.
  }
}

function updateProfile() {
  const profile = read(PROFILE);
  setText('profile-summary', `${profile.character || '—'} · 1W · ${profile.range || '—'} y`);
  const base = 230 + (profile.power - 15) * 2;
  const bonus = profile.range - base;
  setText('profile-note', Number.isFinite(bonus)
    ? `ระยะจาก Power อย่างเดียว ${base} y · โมเดลปรับจากระยะเต็มไม้ ${bonus > 0 ? '+' : ''}${Number(bonus.toFixed(3))} y`
    : 'กรอกระยะเต็มไม้และ Power ให้ครบ');
  if (!profile.character || Object.keys(PROFILE).some(name => !fields[name].validity.valid)) return;
  try {
    localStorage.setItem(storageKey, JSON.stringify(profile));
  } catch {
    setText('profile-note', 'เบราว์เซอร์ปิดการบันทึกโปรไฟล์ การคำนวณยังใช้งานได้');
  }
}

function showWind() {
  const angle = angle360(fields.angle.valueAsNumber || 0);
  needle.style.transform = `rotate(${-angle}deg)`;
  const vector = windVector(fields.wind.valueAsNumber || 0, angle);
  const words = [];
  if (Math.abs(vector.z) > 1e-6) words.push(vector.z > 0 ? 'ลมส่ง' : 'ลมต้าน');
  if (Math.abs(vector.x) > 1e-6) words.push(vector.x > 0 ? 'พัดไปขวา' : 'พัดไปซ้าย');
  setText('wind-description', words.length ? words.join(' · ') : '0° ลมส่ง · 180° ลมต้าน');
}

function updateDial(event) {
  const rect = dial.getBoundingClientRect();
  const x = event.clientX - rect.left - rect.width / 2;
  const y = event.clientY - rect.top - rect.height / 2;
  if (Math.hypot(x, y) < 6) return;
  fields.angle.value = angle360(Math.round(Math.atan2(-x, -y) * 180 / Math.PI));
  markDirty();
  showWind();
}

dial.addEventListener('pointerdown', event => {
  if (event.button !== 0 || !event.isPrimary) return;
  dial.setPointerCapture(event.pointerId);
  updateDial(event);
});
dial.addEventListener('pointermove', event => {
  if (dial.hasPointerCapture(event.pointerId)) updateDial(event);
});

function draw() {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas.getBoundingClientRect();
  const density = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * density);
  canvas.height = Math.round(height * density);
  ctx.scale(density, density);
  if (!graph) return;

  const { path, input, reachable } = graph;
  const left = 26;
  const top = 12;
  const right = width - 12;
  const bottom = height - 23;
  const ymax = Math.max(5, ...path.map(point => point.y / (1.094 * 3.2)));
  const ymin = Math.min(0, input.elevation, ...path.map(point => point.y / (1.094 * 3.2)));
  const px = yards => left + (right - left) * 0.98 * yards / input.distance;
  const py = meters => bottom - (bottom - top) * (meters - ymin) / (ymax - ymin);

  ctx.font = '10px system-ui';
  ctx.fillStyle = '#aebfb6';
  ctx.strokeStyle = '#34463d';
  for (let index = 0; index <= 3; index++) {
    const y = top + (bottom - top) * index / 3;
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
    ctx.stroke();
    ctx.fillText((ymax - (ymax - ymin) * index / 3).toFixed(0), 0, y + 3);
  }
  ctx.fillText('0', left, height - 5);
  ctx.textAlign = 'right';
  ctx.fillText(input.distance.toFixed(2), right, height - 5);
  if (path.length) {
    ctx.strokeStyle = reachable ? '#b9f48a' : '#ffdc9e';
    ctx.lineWidth = 2;
    if (!reachable) ctx.setLineDash([5, 4]);
    ctx.beginPath();
    path.forEach(({ z, y }, index) => {
      const xPos = px(z / 3.2);
      const yPos = py(y / (1.094 * 3.2));
      if (index === 0) ctx.moveTo(xPos, yPos);
      else ctx.lineTo(xPos, yPos);
    });
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.fillStyle = '#fff';
  ctx.arc(px(input.distance), py(input.elevation), 3, 0, 2 * Math.PI);
  ctx.fill();
}

function calculate() {
  const input = { ...read(PROFILE), ...read(CASE_001), powerShot: Number(fields.powerShot.value) };
  if (!input.character) {
    document.querySelector('.profile').open = true;
    fields.character.focus();
    setText('message', 'กรอกชื่อตัวละครก่อนคำนวณ');
    return;
  }
  input.angle = angle360(input.angle);
  fields.angle.value = input.angle;
  showWind();
  updateContext();
  const result = solve(input);
  const diagnostic = !result.reachable && result.fraction !== undefined;
  const status = document.querySelector('#result-state');
  status.classList.toggle('out', !result.reachable);
  setText('result-state', result.reachable ? 'อยู่ในระยะ' : 'นอกช่วงที่ตีได้');
  setText('message', result.reachable ? 'วิถีจำลองผ่านจุดปากหลุมขณะลูกกำลังตก'
    : diagnostic ? `ระยะ ${input.distance.toFixed(2)} y ต้องใช้แรงเกิน 100%`
      : 'แบบจำลองไม่พบแรงและมุมที่ถึงปากหลุมในช่วงค้นหา');
  document.querySelector('#diagnostic').hidden = !diagnostic;
  setText('percent', result.fraction === undefined ? '—' : `${(result.fraction * 100).toFixed(2)}%`);
  setText('shot-power', result.shotPower === undefined ? '—' : `${result.shotPower.toFixed(2)} y`);
  setText('correction', result.aimPB === undefined ? '—' : `${Math.abs(result.aimPB).toFixed(2)} PB`);
  const direction = Math.abs(result.aimPB) < 0.005 ? 'เล็งตรง' : result.aimPB < 0 ? 'เล็งซ้าย' : 'เล็งขวา';
  setText('direction', result.aimPB === undefined ? '' : `${direction} · ${Math.abs(result.aimDegrees).toFixed(2)}°`);
  setText('carry', result.carry === null ? 'ไม่พบวิถีถึงระดับหลุม' : `${result.carry.toFixed(2)} y`);
  setText('hwi', result.hwi == null ? '—' : `${result.hwi.toFixed(3)} y/หน่วยลมด้านข้าง`);
  graph = { input, reachable: result.reachable, path: result.path ?? [] };
  draw();
}

function markDirty() {
  document.querySelector('#result-state').classList.remove('out');
  setText('result-state', 'รอคำนวณ');
  setText('message', 'ค่าเปลี่ยนแล้ว กดคำนวณจุดตกแรกเพื่ออัปเดต');
  document.querySelector('#diagnostic').hidden = true;
  for (const id of ['percent', 'shot-power', 'correction', 'carry', 'hwi']) setText(id, '—');
  setText('direction', '');
  graph = undefined;
  draw();
  updateContext();
}

function updateContext() {
  const shot = read(CASE_001);
  setText('context', Object.keys(shot).every(key => shot[key] === CASE_001[key])
    ? 'Blue Lagoon · หลุม 2 · Par 3' : '');
}

form.addEventListener('invalid', event => {
  if (event.target.name in PROFILE) document.querySelector('.profile').open = true;
}, true);
form.addEventListener('submit', event => {
  event.preventDefault();
  calculate();
});
form.addEventListener('input', event => {
  if (event.target.name in PROFILE) updateProfile();
  if (event.target.name === 'powerShot') markDirty();
  if (event.target.name === 'wind' || event.target.name === 'angle') showWind();
  markDirty();
});
document.querySelector('#preset').addEventListener('click', () => {
  fill({ ...PROFILE, ...CASE_001 });
  fields.powerShot.value = '0';
  updateProfile();
  calculate();
});

loadProfile();
fill(CASE_001);
updateProfile();
calculate();
if ('ResizeObserver' in window) new ResizeObserver(draw).observe(canvas);
else window.addEventListener('resize', draw);
