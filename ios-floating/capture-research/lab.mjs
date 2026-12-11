import { createDataStore, FIELD_SPECS } from './data.mjs';
import { analyzeFixture } from './ocr.mjs';
import { calculateEntered } from './calculation.mjs';

const labels = {
  distance: 'Distance (y)', elevation: 'Elevation (m)', windSpeed: 'Wind speed',
  windAngle: 'Wind angle · Engine (°)', club: 'Club', powerShot: 'Power Shot',
  ground: 'Ground (%)', spin: 'Applied spin', curve: 'Applied curve',
};
const store = createDataStore();
const table = document.querySelector('#fields');
const status = document.querySelector('#status');
const validation = document.querySelector('#validation');
const rows = new Map();
let file = null;
let busy = false;
let generation = 0;

for (const [field, spec] of Object.entries(FIELD_SPECS)) {
  const row = table.insertRow();
  row.insertCell().textContent = labels[field];
  const input = document.createElement(spec.choices ? 'select' : 'input');
  input.setAttribute('aria-label', labels[field]);
  if (spec.choices) {
    input.add(new Option('ไม่ระบุ', ''));
    for (const choice of spec.choices) input.add(new Option(choice, choice));
  } else {
    input.type = 'number'; input.step = 'any'; input.min = spec.min; input.max = spec.max;
  }
  row.insertCell().append(input);
  const kind = document.createElement('select');
  for (const [value, label] of [['manual', 'ป้อนเอง'], ['assumption', 'สมมติฐาน'], ['calibrated', 'ผู้ใช้ระบุว่าปรับเทียบ']]) kind.add(new Option(label, value));
  kind.setAttribute('aria-label', 'ที่มา ' + labels[field]);
  row.insertCell().append(kind);
  const evidence = document.createElement('input');
  evidence.placeholder = 'ระบุหลักฐานเมื่อเลือกปรับเทียบ';
  evidence.setAttribute('aria-label', 'หลักฐาน ' + labels[field]);
  row.insertCell().append(evidence);
  const observation = row.insertCell();
  observation.textContent = 'ยังไม่มีข้อมูลภาพ';
  const update = () => {
    try {
      store.setManual(field, input.value, kind.value, evidence.value);
      validation.textContent = input.value ? 'บันทึกข้อมูลที่ระบุแล้ว' : 'ล้างค่าที่เลือกแล้ว';
    } catch {
      // Never leave a formerly valid value selected after the form becomes invalid.
      store.setManual(field, '');
      validation.textContent = 'ค่าไม่ถูกต้อง หรือยังไม่ได้ระบุหลักฐานการปรับเทียบ';
    }
  };
  for (const element of [input, kind, evidence]) element.addEventListener('input', update);
  rows.set(field, observation);
}

document.querySelector('#image').addEventListener('change', event => {
  generation++;
  file = event.target.files[0] || null;
  store.clearObservations();
  for (const cell of rows.values()) cell.textContent = 'ยังไม่มีข้อมูลภาพ';
  status.textContent = file ? 'เลือกภาพแล้ว กดทดลองอ่านภาพ' : 'ยังไม่ได้เลือกภาพ';
});

document.querySelector('#read').addEventListener('click', async () => {
  if (!file || busy) return;
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) { status.textContent = 'ชนิดภาพไม่รองรับ'; return; }
  busy = true;
  const run = generation;
  const selected = file;
  document.querySelector('#read').disabled = true;
  let bitmap;
  try {
    bitmap = await createImageBitmap(selected);
    const observations = await analyzeFixture(bitmap, () => Tesseract.createWorker('eng', 1, {
      workerPath: './vendor/worker.min.js', corePath: new URL('./vendor/tesseract-core-lstm.wasm.js', location.href).href,
      langPath: new URL('./vendor/', location.href).href, gzip: false,
    }), field => { if (run === generation) status.textContent = 'กำลังอ่าน ' + labels[field]; });
    if (run !== generation) return;
    store.clearObservations();
    for (const [field, observation] of Object.entries(observations)) {
      store.observe(field, observation.raw, observation.confidence, observation.origin);
    }
    for (const [field, item] of Object.entries(store.snapshot())) {
      const observed = item.observation;
      rows.get(field).textContent = !observed?.raw ? 'ไม่พบ / ไม่ได้อ่าน'
        : observed.raw + (observed.confidence === null ? ' · ไม่ใช่มุม Engine' : ' · confidence ดิบ ' + observed.confidence.toFixed(0) + '/100') + ' · ไม่ยืนยัน';
    }
    status.textContent = 'อ่านภาพตัวอย่างเสร็จแล้ว ค่าในภาพไม่ถูกนำไปใช้โดยอัตโนมัติ';
  } catch {
    if (run === generation) status.textContent = 'อ่านภาพไม่ได้ ตรวจสอบไฟล์และลองใหม่';
  } finally {
    bitmap?.close();
    busy = false;
    document.querySelector('#read').disabled = false;
  }
});

document.querySelector('#calculate').addEventListener('click', () => {
  const output = document.querySelector('#calculation');
  const calculation = calculateEntered(store.snapshot());
  if (calculation.missing) {
    output.textContent = 'ยังไม่ได้ระบุ: ' + calculation.missing.map(field => labels[field]).join(', ');
    return;
  }
  const result = calculation.result;
  if (result.fraction === undefined) { output.textContent = 'ไม่พบคำตอบในช่วงจำลอง'; return; }
  const direction = result.aimDegrees < 0 ? 'ซ้าย' : 'ขวา';
  output.textContent = `${result.reachable ? 'อยู่ในระยะ' : 'เกิน 100% · ค่าวิเคราะห์'} · ${(result.fraction * 100).toFixed(2)}% · ${result.shotPower.toFixed(2)}y · เล็ง${direction} ${Math.abs(result.aimDegrees).toFixed(2)}° · สมมติ slope 0 · ยังไม่ยืนยันกับเกม`;
});
