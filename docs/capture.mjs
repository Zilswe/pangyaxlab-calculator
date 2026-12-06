import { detectArrow, parsePowerIndicator, resolveDisplayedRange } from './vision.mjs';
// Screenshot OCR runs entirely in the browser. Regions are editable and stored locally.
const fields = [
  ['course', 'สนาม', 'text'], ['hole', 'หมายเลขหลุม', 'number'], ['par', 'Par', 'number'],
  ['distance', 'ระยะหลุม (y)', 'number'], ['elevation', 'ความสูง (m)', 'number'],
  ['club', 'ประเภทไม้', 'text'], ['range', 'ระยะไม้ (y)', 'number'],
  ['wind', 'แรงลม', 'number'], ['windDirection', 'ทิศทางลม', 'text'],
  ['currentAim', 'มุมเล็งปัจจุบัน', 'text'], ['lateral', 'ระยะด้านข้าง', 'text'],
  ['spin', 'สปินที่ใช้', 'number'], ['curve', 'เคิร์ฟที่ใช้', 'number'],
  ['powerShot', 'สถานะ Power Shot', 'text'],
];
const form = document.querySelector('#calculator');
const selection = document.querySelector('#capture-field');
const canvas = document.querySelector('#capture-canvas');
const status = document.querySelector('#capture-status');
const inputs = Object.fromEntries(['x', 'y', 'w', 'h'].map(k => [k, document.querySelector('#roi-' + k)]));
const results = document.querySelector('#capture-results');
const storageKey = 'pangyaxlab.roi.v1';
const candidates = new Map();
let regions = {};
let bitmap = null;
let worker;
let busy = false;
let generation = 0;

for (const [key, label] of fields) selection.add(new Option(label, key));
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
  if (saved && typeof saved === 'object' && !Array.isArray(saved)) regions = saved;
} catch { status.textContent = 'อ่านกรอบที่บันทึกไว้ไม่ได้'; }

function validRegion(r) {
  return r && ['x', 'y', 'w', 'h'].every(k => Number.isFinite(r[k])) &&
    r.x >= 0 && r.y >= 0 && r.w > 0 && r.h > 0 && r.x + r.w <= 100 && r.y + r.h <= 100;
}
function regionFromInputs() {
  return Object.fromEntries(Object.entries(inputs).map(([k, el]) => [k, el.valueAsNumber]));
}
function showRegion() {
  const region = regions[selection.value];
  for (const [key, input] of Object.entries(inputs)) input.value = validRegion(region) ? region[key] : '';
  draw();
}
function draw() {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!bitmap) return;
  ctx.drawImage(bitmap, 0, 0);
  const r = regionFromInputs();
  if (!validRegion(r)) return;
  ctx.strokeStyle = '#b9f48a';
  ctx.lineWidth = Math.max(2, canvas.width / 600);
  ctx.strokeRect(r.x / 100 * canvas.width, r.y / 100 * canvas.height, r.w / 100 * canvas.width, r.h / 100 * canvas.height);
}
async function loadImage(file) {
  if (!file || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    status.textContent = 'เลือกไฟล์ PNG, JPEG หรือ WebP';
    return;
  }
  try {
    const image = await createImageBitmap(file);
    if (image.width * image.height > 40000000) {
      image.close();
      throw new Error('size');
    }
    generation++;
    if (bitmap) bitmap.close();
    bitmap = image;
    canvas.width = image.width;
    canvas.height = image.height;
    candidates.clear();
    renderResults();
    draw();
    status.textContent = `ภาพ ${image.width} × ${image.height} พร้อมกำหนดกรอบ`;
  } catch {
    status.textContent = 'เปิดภาพไม่ได้ หรือภาพมีขนาดเกิน 40 ล้านพิกเซล';
  }
}
document.querySelector('#capture-file').addEventListener('change', e => {
  loadImage(e.target.files[0]);
  e.target.value = '';
});
document.addEventListener('paste', e => {
  const item = [...(e.clipboardData?.items || [])].find(x => x.kind === 'file' && x.type.startsWith('image/'));
  if (item) { e.preventDefault(); loadImage(item.getAsFile()); }
});
selection.addEventListener('change', showRegion);
for (const el of Object.values(inputs)) el.addEventListener('input', () => {
  candidates.delete(selection.value);
  renderResults();
  draw();
});
// Provisional visual regions from the supplied Power Shot 1895 × 1065 reference.
// They are an editable starting point, not a validated screen-layout detector.
document.querySelector('#roi-preset').addEventListener('click', () => {
  regions = {
    course: { x: 0.4, y: 3.8, w: 6.5, h: 2.6 },
    hole: { x: 7.2, y: 3.8, w: 3.6, h: 2.6 },
    par: { x: 11.4, y: 3.8, w: 3.4, h: 2.6 },
    distance: { x: 46.7, y: 12, w: 7, h: 3.6 },
    elevation: { x: 50.6, y: 9, w: 5.7, h: 3.2 },
    club: { x: 0.6, y: 78.6, w: 4, h: 3.6 },
    range: { x: 1, y: 71.7, w: 4.3, h: 3.5 },
    wind: { x: 96.0, y: 91.5, w: 3, h: 3.5 },
    currentAim: { x: 89.4, y: 31, w: 8.5, h: 3.6 },
    lateral: { x: 89.7, y: 34.6, w: 8, h: 2.9 },
    powerShot: { x: 46.8, y: 88.0, w: 4.1, h: 3.7 },
    windDirection: { x: 91.5, y: 81.2, w: 8.0, h: 14.4 },
  };
  candidates.clear();
  renderResults();
  try {
    localStorage.setItem(storageKey, JSON.stringify(regions));
    status.textContent = 'ตั้งกรอบเบื้องต้นแล้ว ตรวจตำแหน่งทุกช่องกับภาพก่อนอ่าน';
  } catch { status.textContent = 'บันทึกกรอบลงเบราว์เซอร์ไม่ได้'; }
  showRegion();
});
document.querySelector('#roi-save').addEventListener('click', () => {
  const r = regionFromInputs();
  if (!validRegion(r)) { status.textContent = 'กรอบต้องอยู่ภายในภาพและมีขนาดมากกว่า 0'; return; }
  regions[selection.value] = r;
  candidates.delete(selection.value);
  renderResults();
  try {
    localStorage.setItem(storageKey, JSON.stringify(regions));
    status.textContent = 'บันทึกกรอบแล้ว';
  } catch { status.textContent = 'บันทึกกรอบลงเบราว์เซอร์ไม่ได้'; }
});

let dragStart;
function point(e) {
  const box = canvas.getBoundingClientRect();
  return { x: Math.max(0, Math.min(100, (e.clientX - box.left) / box.width * 100)),
    y: Math.max(0, Math.min(100, (e.clientY - box.top) / box.height * 100)) };
}
canvas.addEventListener('pointerdown', e => {
  if (!bitmap || !e.isPrimary || e.button !== 0) return;
  candidates.delete(selection.value);
  renderResults();
  dragStart = point(e);
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  if (!dragStart || !canvas.hasPointerCapture(e.pointerId)) return;
  const end = point(e);
  const r = { x: Math.min(dragStart.x, end.x), y: Math.min(dragStart.y, end.y),
    w: Math.abs(end.x - dragStart.x), h: Math.abs(end.y - dragStart.y) };
  for (const [key, input] of Object.entries(inputs)) input.value = r[key].toFixed(1);
  draw();
});
canvas.addEventListener('pointerup', () => { dragStart = undefined; });

function renderResults() {
  results.replaceChildren();
  for (const [key, label] of fields) {
    const row = results.insertRow();
    row.insertCell().textContent = label;
    const found = candidates.get(key);
    row.insertCell().textContent = found?.text ? 'Uncertain · ตรวจสอบ' : 'Not Detected';
    row.insertCell().textContent = Number.isFinite(found?.confidence) ? found.confidence.toFixed(1) + ' / 100' : '—';
    const input = document.createElement('input');
    input.type = 'text';
    input.value = found?.text || '';
    input.setAttribute('aria-label', 'ค่า OCR ' + label);
    input.addEventListener('input', () => {
      candidates.set(key, { ...candidates.get(key), text: input.value });
    });
    row.insertCell().append(input);
  }
}

document.querySelector('#capture-read').addEventListener('click', async () => {
  if (!bitmap || busy) { status.textContent = bitmap ? 'กำลังอ่านภาพอยู่' : 'เลือกภาพก่อน'; return; }
  const configured = fields.filter(([key]) => validRegion(regions[key]));
  if (!configured.length) { status.textContent = 'บันทึกกรอบอย่างน้อยหนึ่งช่องก่อน'; return; }
  busy = true;
  const currentGeneration = generation;
  for (const [key] of configured) candidates.delete(key);
  renderResults();
  const source = document.createElement('canvas');
  source.width = canvas.width;
  source.height = canvas.height;
  source.getContext('2d').drawImage(bitmap, 0, 0);
  try {
    status.textContent = 'กำลังเตรียม OCR ในเบราว์เซอร์';
    if (!worker) worker = await Tesseract.createWorker('eng', 1, {
      workerPath: './ocr-assets/worker.min.js',
      corePath: new URL('./ocr-assets/tesseract-core-lstm.wasm.js', location.href).href,
      langPath: new URL('./ocr-assets/', location.href).href,
      gzip: false,
    });
    await worker.setParameters({ tessedit_pageseg_mode: '7' });
    for (const [key, label] of configured) {
      if (currentGeneration !== generation) break;
      status.textContent = 'กำลังอ่าน ' + label;
      const r = regions[key];
      const cropped = document.createElement('canvas');
      cropped.width = Math.max(1, Math.round(r.w / 100 * source.width));
      cropped.height = Math.max(1, Math.round(r.h / 100 * source.height));
      cropped.getContext('2d').drawImage(source, r.x / 100 * source.width, r.y / 100 * source.height,
        r.w / 100 * source.width, r.h / 100 * source.height, 0, 0, cropped.width, cropped.height);
      if (key === 'windDirection') {
        const pixels = cropped.getContext('2d').getImageData(0, 0, cropped.width, cropped.height);
        const arrow = detectArrow(pixels);
        candidates.set(key, { text: arrow ? `มุมภาพ ${arrow.imageDegrees.toFixed(1)}° (ยังไม่ปรับเทียบทิศลม)` : '', confidence: null });
        continue;
      }
      const result = await worker.recognize(cropped);
      if (currentGeneration !== generation) break;
      candidates.set(key, { text: result.data.text.trim(), confidence: result.data.confidence });
    }
    if (currentGeneration === generation) {
      renderResults();
      status.textContent = 'อ่านเสร็จแล้ว ตรวจสอบค่าทุกช่องก่อนนำไปใช้';
    }
  } catch (error) {
    status.textContent = 'อ่านภาพไม่ได้ ตรวจสอบไฟล์ OCR และลองใหม่';
    console.error(error);
  } finally { busy = false; }
});

document.querySelector('#capture-apply').addEventListener('click', () => {
  const mapping = { distance: 'distance', elevation: 'elevation', wind: 'wind', spin: 'spin', curve: 'curve' };
  let applied = 0;
  for (const [key, target] of Object.entries(mapping)) {
    const raw = candidates.get(key)?.text?.trim();
    // Require an unambiguous number, allowing a trailing unit only.
    const match = raw?.match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*(?:y|yd|m|°)?$/i);
    if (!match) continue;
    const field = form.elements[target];
    const previous = field.value;
    field.value = match[1];
    if (!field.validity.valid || !Number.isFinite(field.valueAsNumber)) { field.value = previous; continue; }
    field.dispatchEvent(new Event('input', { bubbles: true }));
    applied++;
  }
  // Apply range and power mode as a pair, so 267 in Power Shot does not become
  // a 267-yard base range plus a second Power Shot bonus.
  const indicator = parsePowerIndicator(candidates.get('powerShot')?.text || '');
  const rangeText = candidates.get('range')?.text?.trim();
  const rangeMatch = rangeText?.match(/^(\d+(?:\.\d+)?)\s*(?:y|yd)?$/i);
  if (indicator && rangeMatch) {
    const modeValue = indicator === 'active' ? '10' : '0';
    const powerBonus = Number(modeValue);
    const normalRange = resolveDisplayedRange(Number(rangeMatch[1]), indicator, powerBonus);
    const rangeField = form.elements.range;
    const previous = rangeField.value;
    rangeField.value = String(normalRange);
    if (rangeField.validity.valid && Number.isFinite(rangeField.valueAsNumber)) {
      form.elements.powerShot.value = modeValue;
      rangeField.dispatchEvent(new Event('input', { bubbles: true }));
      form.elements.powerShot.dispatchEvent(new Event('input', { bubbles: true }));
      applied += 2;
    } else rangeField.value = previous;
  }
  const shotForm = document.querySelector('#shot-form');
  for (const [key, target] of [['course', 'course'], ['hole', 'hole'], ['currentAim', 'actualAim']]) {
    const raw = candidates.get(key)?.text?.trim();
    if (!raw) continue;
    if (key !== 'course' && !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)) continue;
    const field = shotForm.elements[target];
    const previous = field.value;
    field.value = raw;
    if (!field.validity.valid || (key !== 'course' && !Number.isFinite(field.valueAsNumber))) {
      field.value = previous;
      continue;
    }
    applied++;
  }
  status.textContent = `นำไปใช้ ${applied} ช่อง ตรวจสอบข้อมูลก่อนใช้ในเกม`;
});
renderResults();
showRegion();
