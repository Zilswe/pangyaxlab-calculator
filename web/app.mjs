import { PROFILE, CASE_001, solve, simulate, windVector } from './physics.mjs';
import { SCHEMA_VERSION, ENGINE_VERSION, inputValid, migrateShot, errors, completeness } from './history.mjs';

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
  fields.angle.value = angle360(Math.round(Math.atan2(-x, -y) * 1800 / Math.PI) / 10);
  showWind();
  scheduleCalculation();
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
  setText('lateral', result.aimPB === undefined ? '—' : `${Math.abs(result.aimPB * 0.2167).toFixed(3)} y · ${direction} (ยังไม่ปรับเทียบ)`);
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
  for (const id of ['percent', 'shot-power', 'correction', 'carry', 'hwi', 'lateral']) setText(id, '—');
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
  clearTimeout(calculationTimer);
  calculate();
});
form.addEventListener('input', event => {
  if (event.target.name in PROFILE) updateProfile();
  if (event.target.name === 'powerShot') markDirty();
  if (event.target.name === 'wind' || event.target.name === 'angle') showWind();
  scheduleCalculation();
});
for (const [id, step] of [['angle-minus', -0.1], ['angle-plus', 0.1]]) {
  document.getElementById(id).addEventListener('click', () => {
    fields.angle.value = (Math.round(angle360((fields.angle.valueAsNumber || 0) + step) * 10) / 10 % 360).toFixed(1);
    showWind();
    scheduleCalculation();
  });
}
document.querySelector('#preset').addEventListener('click', () => {
  fill({ ...PROFILE, ...CASE_001 });
  fields.powerShot.value = '0';
  updateProfile();
  calculate();
});

let calculationTimer;
function scheduleCalculation() {
  markDirty();
  clearTimeout(calculationTimer);
  calculationTimer = setTimeout(() => {
    if (form.checkValidity()) calculate();
    else setText('message', 'ตรวจสอบข้อมูลที่กรอกก่อนคำนวณ');
  }, 180);
}

loadProfile();
fill(CASE_001);
updateProfile();
calculate();
if ('ResizeObserver' in window) new ResizeObserver(draw).observe(canvas);
else window.addEventListener('resize', draw);

const historyKey = 'pangyaxlab.shots.v1';
const shotForm = document.querySelector('#shot-form');
const historyBody = document.querySelector('#history');
const historyStatus = document.querySelector('#history-status');
let shots = [];
let historyReadable = true;

function saveShots(next) {
  if (!historyReadable) {
    historyStatus.textContent = 'ข้อมูลเดิมอ่านไม่ได้ จึงระงับการเขียนเพื่อรักษาข้อมูลเดิม';
    return false;
  }
  try {
    localStorage.setItem(historyKey, JSON.stringify(next));
    shots = next;
    renderShots();
    return true;
  } catch {
    historyStatus.textContent = 'บันทึกไม่สำเร็จ โปรดตรวจพื้นที่จัดเก็บของเบราว์เซอร์';
    return false;
  }
}

function renderShots() {
  historyBody.replaceChildren();
  if (!shots.length) {
    const row = historyBody.insertRow();
    const cell = row.insertCell();
    cell.colSpan = 8;
    cell.textContent = 'ยังไม่มีช็อตที่บันทึก';
    return;
  }
  for (const shot of [...shots].reverse()) {
    const row = historyBody.insertRow();
    const v = shot.input;
    const powerMode = v.powerShot ? 'Power Shot' : 'Normal';
    const display = value => value === null ? '—' : `${value.toFixed(2)} y`;
    const err = errors(shot);
    const reference = ({ unspecified: 'ไม่ระบุระดับ', ground: 'ตกพื้น', 'hole-plane': 'ระนาบปากหลุม' })[shot.actualReference];
    const cells = [
      `${new Date(shot.created).toLocaleString('th-TH')} · ${v.distance}y · ${v.elevation}m · ลม ${v.wind} @ ${v.angle}° · ไม้ ${v.range}y · ${powerMode} · ${shot.course || 'ไม่ระบุสนาม'} · หลุม ${shot.hole ?? '—'} · ${shot.notes || '—'} · Engine ${shot.engineVersion} / Schema ${shot.schemaVersion}`,
      shot.predictedPower === null ? 'ไม่พบคำตอบ' : `${shot.predictedPower.toFixed(2)} y · ${shot.predictedAim.toFixed(3)}°${shot.predictedReachable ? '' : ' (เกิน 100%)'}`,
      `${shot.actualPower} y · ${shot.actualAim}°`,
      `${display(shot.predictedLandingX)} / ${display(shot.predictedLandingZ)}`,
      `${display(shot.actualLandingX)} / ${display(shot.actualLandingZ)} · ${reference}`,
      `${display(err.x)} / ${display(err.z)} / ${display(err.total)}`,
      `${({ unknown: 'ไม่ระบุ', hole: 'ลงหลุม', miss: 'ไม่ลงหลุม' })[shot.outcome]} · ${completeness(shot)}`,
    ];
    for (const value of cells) row.insertCell().textContent = value;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'ลบ';
    remove.setAttribute('aria-label', 'ลบช็อตนี้');
    remove.addEventListener('click', () => {
      if (saveShots(shots.filter(item => item.id !== shot.id))) historyStatus.textContent = 'ลบช็อตแล้ว';
    });
    row.insertCell().append(remove);
  }
}

try {
  const stored = JSON.parse(localStorage.getItem(historyKey) || '[]');
  if (!Array.isArray(stored)) throw new Error('invalid');
  shots = stored.map(migrateShot);
} catch {
  historyReadable = false;
  historyStatus.textContent = 'อ่านประวัติไม่ได้ จึงระงับการเขียนเพื่อรักษาข้อมูลเดิม';
}
renderShots();

shotForm.addEventListener('submit', event => {
  event.preventDefault();
  if (!form.reportValidity()) return;
  const input = { ...read(PROFILE), ...read(CASE_001), powerShot: Number(fields.powerShot.value) };
  input.angle = angle360(input.angle);
  const actualPower = shotForm.elements.actualPower.valueAsNumber;
  const actualAim = shotForm.elements.actualAim.valueAsNumber;
  const readOptional = name => shotForm.elements[name].value === '' ? null : shotForm.elements[name].valueAsNumber;
  const actualLandingX = readOptional('actualLandingX');
  const actualLandingZ = readOptional('actualLandingZ');
  const actualReference = shotForm.elements.actualReference.value;
  if (actualPower > input.range + input.powerShot) {
    historyStatus.textContent = 'แรงตีจริงเกินระยะเต็มไม้ในโหมดที่เลือก';
    shotForm.elements.actualPower.focus();
    return;
  }
  if ((actualLandingX !== null || actualLandingZ !== null) && actualReference === 'unspecified') {
    historyStatus.textContent = 'เลือกชนิดจุดจริงเมื่อกรอกพิกัด X หรือ Z';
    return;
  }
  if (!inputValid(input)) {
    historyStatus.textContent = 'ตรวจสอบช่วงค่าข้อมูลช็อตก่อนบันทึก';
    return;
  }
  const recommendation = solve(input);
  const landing = simulate(input, actualPower / (input.range + input.powerShot), -actualAim * Math.PI / 180);
  const shot = {
    id: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    created: new Date().toISOString(), input, actualPower, actualAim, actualLandingX, actualLandingZ,
    actualReference, outcome: shotForm.elements.outcome.value,
    course: shotForm.elements.course.value, hole: readOptional('hole'), notes: shotForm.elements.notes.value,
    schemaVersion: SCHEMA_VERSION, sourceSchemaVersion: SCHEMA_VERSION, engineVersion: ENGINE_VERSION,
    predictedLandingX: landing ? landing.x / 3.2 : null,
    predictedLandingZ: landing ? landing.z / 3.2 : null,
    predictedPower: recommendation.shotPower ?? null,
    predictedAim: recommendation.aimDegrees ?? null,
    predictedReachable: recommendation.reachable,
  };
  try {
    migrateShot(shot);
    if (saveShots([...shots, shot])) {
      historyStatus.textContent = 'บันทึกช็อตแล้ว';
      shotForm.reset();
    }
  } catch {
    historyStatus.textContent = 'ข้อมูลไม่ถูกต้อง โปรดตรวจสอบข้อมูลก่อนบันทึก';
  }
});

document.querySelector('#export').addEventListener('click', () => {
  const file = new Blob([JSON.stringify({ version: 2, schemaVersion: SCHEMA_VERSION, engineVersion: ENGINE_VERSION, shots }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'pangyaxlab-shots.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

document.querySelector('#import').addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    if (file.size > 5 * 1024 * 1024) throw new Error('size');
    const data = JSON.parse(await file.text());
    if (![1, 2].includes(data.version) || !Array.isArray(data.shots)) throw new Error('format');
    const imported = data.shots.map(migrateShot);
    const existing = new Set(shots.map(shot => shot.id));
    const additions = [];
    for (const shot of imported) {
      if (!existing.has(shot.id)) {
        existing.add(shot.id);
        additions.push(shot);
      }
    }
    if (saveShots([...shots, ...additions])) historyStatus.textContent = `นำเข้า ${additions.length} ช็อตแล้ว`;
  } catch {
    historyStatus.textContent = 'นำเข้าไม่สำเร็จ ตรวจรูปแบบ JSON และขนาดไฟล์ไม่เกิน 5 MB';
  }
  event.target.value = '';
});
