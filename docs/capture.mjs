import { detectArrow, imageToEngineAngle } from './vision.mjs';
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
const filter = document.querySelector('#roi-filter');
const storageKey = 'pangyaxlab.roi.v1';
const candidates = new Map();
let regions = {};
let bitmap = null;
let worker;
let thaiWorker;
let busy = false;
let generation = 0;
let detectedWindDegrees = null;

function renderWindAudit() {
  const format = value => value === null ? '—' : `${value.toFixed(1)}°`;
  document.querySelector('#wind-image-angle').textContent = format(detectedWindDegrees);
  document.querySelector('#wind-engine-toward').textContent = format(imageToEngineAngle(detectedWindDegrees, 'toward'));
  document.querySelector('#wind-engine-from').textContent = format(imageToEngineAngle(detectedWindDegrees, 'from'));
  const input = form.elements.angle;
  document.querySelector('#wind-engine-active').textContent = input.validity.valid && Number.isFinite(input.valueAsNumber)
    ? format(((input.valueAsNumber % 360) + 360) % 360) : '—';
}
form.elements.angle.addEventListener('input', renderWindAudit);
for (const id of ['angle-minus', 'angle-plus', 'preset']) {
  document.getElementById(id).addEventListener('click', renderWindAudit);
}
for (const type of ['pointerdown', 'pointermove']) {
  document.querySelector('#dial').addEventListener(type, renderWindAudit);
}
form.addEventListener('submit', renderWindAudit);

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
  return { ...Object.fromEntries(Object.entries(inputs).map(([k, el]) => [k, el.valueAsNumber])), filter: filter.value };
}
function showRegion() {
  const region = regions[selection.value];
  for (const [key, input] of Object.entries(inputs)) input.value = validRegion(region) ? region[key] : '';
  filter.value = region?.filter || 'raw';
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
  if (liveStream) stopLive();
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
    detectedWindDegrees = null;
    renderWindAudit();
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
for (const el of [...Object.values(inputs), filter]) el.addEventListener('input', () => {
  candidates.delete(selection.value);
  if (selection.value === 'windDirection') { detectedWindDegrees = null; renderWindAudit(); }
  renderResults();
  draw();
});
// Provisional visual regions from the supplied Power Shot 1895 × 1065 reference.
// They are an editable starting point, not a validated screen-layout detector.
document.querySelector('#roi-preset').addEventListener('click', () => {
  regions = {
    course: { x: 0.36939, y: 3.56139, w: 6.17414, h: 2.53046, filter: 'raw' },
    hole: { x: 9.81530, y: 3.28022, w: 0.89710, h: 2.90534, filter: 'white' },
    par: { x: 13.56201, y: 3.28022, w: 0.94987, h: 2.99906, filter: 'white' },
    distance: { x: 46.43799, y: 11.43393, w: 7.12401, h: 4.02999, filter: 'red' },
    elevation: { x: 50.65963, y: 8.43486, w: 5.27704, h: 3.28022, filter: 'white' },
    club: { x: 0.79156, y: 77.78819, w: 3.95778, h: 5.15464, filter: 'white' },
    range: { x: 0.79156, y: 70.75914, w: 4.48549, h: 4.21743, filter: 'white' },
    wind: { x: 96.62269, y: 91.09653, w: 0.84433, h: 2.53046, filter: 'white' },
    spin: { x: 3.32454, y: 96.71978, w: 1.05541, h: 2.90534, filter: 'white' },
    curve: { x: 8.28496, y: 96.53233, w: 1.10818, h: 3.28022, filter: 'white' },
    powerShot: { x: 47.22955, y: 87.91003, w: 3.06069, h: 2.62418, filter: 'white' },
    windDirection: { x: 91.71504, y: 81.25586, w: 7.86280, h: 13.87067, filter: 'raw' },
    currentAim: { x: 92.87599, y: 30.45923, w: 5.54090, h: 3.74883, filter: 'white' },
  };
  candidates.clear();
  detectedWindDegrees = null;
  renderWindAudit();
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
  if (selection.value === 'windDirection') { detectedWindDegrees = null; renderWindAudit(); }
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
  if (selection.value === 'windDirection') { detectedWindDegrees = null; renderWindAudit(); }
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

async function readCapture() {
  if (!bitmap || busy) { status.textContent = bitmap ? 'กำลังอ่านภาพอยู่' : 'เลือกภาพก่อน'; return; }
  const configured = fields.filter(([key]) => validRegion(regions[key]));
  if (!configured.length) { status.textContent = 'บันทึกกรอบอย่างน้อยหนึ่งช่องก่อน'; return; }
  busy = true;
  const currentGeneration = generation;
  for (const [key] of configured) candidates.delete(key);
  if (configured.some(([key]) => key === 'windDirection')) { detectedWindDegrees = null; renderWindAudit(); }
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
      const sx = Math.round(r.x / 100 * source.width);
      const sy = Math.round(r.y / 100 * source.height);
      const ex = Math.round((r.x + r.w) / 100 * source.width);
      const ey = Math.round((r.y + r.h) / 100 * source.height);
      cropped.width = Math.max(1, ex - sx);
      cropped.height = Math.max(1, ey - sy);
      const cropContext = cropped.getContext('2d');
      cropContext.imageSmoothingEnabled = false;
      cropContext.drawImage(source, sx, sy, cropped.width, cropped.height, 0, 0, cropped.width, cropped.height);
      if (key === 'windDirection') {
        const pixels = cropped.getContext('2d').getImageData(0, 0, cropped.width, cropped.height);
        const arrow = detectArrow(pixels);
        detectedWindDegrees = arrow ? arrow.imageDegrees : null;
        renderWindAudit();
        candidates.set(key, { text: arrow ? `มุมภาพ ${arrow.imageDegrees.toFixed(1)}° (ยังไม่ปรับเทียบทิศลม)` : '', confidence: null });
        continue;
      }
      let target = cropped;
      if (r.filter === 'white' || r.filter === 'red') {
        target = document.createElement('canvas');
        target.width = Math.min(4000, cropped.width * 4);
        target.height = Math.min(4000, cropped.height * 4);
        const ctx = target.getContext('2d', { willReadFrequently: true });
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(cropped, 0, 0, target.width, target.height);
        const image = ctx.getImageData(0, 0, target.width, target.height);
        for (let i = 0; i < image.data.length; i += 4) {
          const red = image.data[i], green = image.data[i + 1], blue = image.data[i + 2];
          const selected = r.filter === 'white' ? red > 180 && green > 180 && blue > 180
            : red > 140 && red > green * 1.35 && red > blue * 1.35;
          const value = selected ? 0 : 255;
          image.data[i] = image.data[i + 1] = image.data[i + 2] = value;
          image.data[i + 3] = 255;
        }
        ctx.putImageData(image, 0, 0);
      }
      const whitelist = ['hole', 'par', 'range', 'wind', 'spin', 'curve'].includes(key) ? '0123456789'
        : key === 'distance' || key === 'elevation' ? '0123456789.-'
        : key === 'powerShot' ? '0123456789PSps' : key === 'club' ? '0123456789WwIiPpSs' : '';
      let activeWorker = worker;
      if (key === 'currentAim') {
        if (!thaiWorker) thaiWorker = await Tesseract.createWorker('tha+eng', 1, {
          workerPath: './ocr-assets/worker.min.js',
          corePath: new URL('./ocr-assets/tesseract-core-lstm.wasm.js', location.href).href,
          langPath: new URL('./ocr-assets/', location.href).href,
          gzip: false,
        });
        activeWorker = thaiWorker;
      }
      await activeWorker.setParameters({ tessedit_char_whitelist: whitelist, tessedit_pageseg_mode: ['wind', 'spin', 'curve', 'powerShot', 'currentAim'].includes(key) ? '8' : '7' });
      const result = await activeWorker.recognize(target);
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
}
document.querySelector('#capture-read').addEventListener('click', readCapture);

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
  // The indicator is informational and never changes power or club range.
  // Range interpretation is pending confirmation for the displayed mode.
  const shotForm = document.querySelector('#shot-form');
  for (const [key, target] of [['course', 'course'], ['hole', 'hole'], ['currentAim', 'actualAim']]) {
    const foundText = candidates.get(key)?.text?.trim();
    const raw = key === 'currentAim' && foundText === 'ตรงพิน' ? '0' : foundText;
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
renderWindAudit();

let liveStream = null;
let liveTimer = null;
let liveVideo = null;
const startButton = document.querySelector('#live-start');
const stopButton = document.querySelector('#live-stop');
const manualButton = document.querySelector('#live-manual');

function stopLive() {
  generation++;
  clearTimeout(liveTimer);
  liveTimer = null;
  if (liveStream) for (const track of liveStream.getTracks()) track.stop();
  liveStream = null;
  if (liveVideo) { liveVideo.pause(); liveVideo.srcObject = null; }
  liveVideo = null;
  startButton.disabled = false;
  stopButton.disabled = true;
  manualButton.disabled = true;
  status.textContent = 'หยุดแชร์หน้าจอแล้ว';
}

async function captureLiveFrame() {
  if (!liveStream || !liveVideo || busy || liveVideo.readyState < 2) return;
  const stream = liveStream;
  const image = await createImageBitmap(liveVideo);
  if (stream !== liveStream) { image.close(); return; }
  if (bitmap) bitmap.close();
  bitmap = image;
  canvas.width = image.width;
  canvas.height = image.height;
  draw();
  await readCapture();
}

async function liveLoop(stream) {
  if (stream !== liveStream) return;
  const started = performance.now();
  try {
    await captureLiveFrame();
  } catch (error) {
    status.textContent = 'จับภาพจากหน้าต่างไม่ได้';
    console.error(error);
  }
  if (stream === liveStream) liveTimer = setTimeout(() => liveLoop(stream), Math.max(0, 1000 - (performance.now() - started)));
}

startButton.addEventListener('click', async () => {
  if (liveStream) return;
  if (!navigator.mediaDevices?.getDisplayMedia) {
    status.textContent = 'เบราว์เซอร์นี้ไม่รองรับการแชร์หน้าต่าง หรือหน้าเว็บไม่ได้ใช้ HTTPS';
    return;
  }
  if (!fields.some(([key]) => validRegion(regions[key]))) {
    status.textContent = 'กำหนดกรอบก่อนเริ่มแชร์';
    return;
  }
  startButton.disabled = true;
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: { displaySurface: 'window' }, audio: false,
      monitorTypeSurfaces: 'exclude', selfBrowserSurface: 'exclude',
    });
    const track = stream.getVideoTracks()[0];
    const surface = track?.getSettings().displaySurface;
    if (!track || (surface && surface !== 'window')) {
      for (const item of stream.getTracks()) item.stop();
      throw new Error('window-required');
    }
    generation++;
    liveStream = stream;
    liveVideo = document.createElement('video');
    liveVideo.muted = true;
    liveVideo.playsInline = true;
    liveVideo.srcObject = stream;
    track.addEventListener('ended', stopLive, { once: true });
    await liveVideo.play();
    if (stream !== liveStream) return;
    stopButton.disabled = false;
    manualButton.disabled = false;
    status.textContent = 'กำลังแชร์หน้าต่าง ตรวจสอบว่าคุณเลือกหน้าต่างเกม';
    liveLoop(stream);
  } catch (error) {
    if (liveStream) stopLive();
    startButton.disabled = false;
    status.textContent = error.message === 'window-required'
      ? 'โปรดเลือกแชร์หน้าต่างเกมเท่านั้น' : 'ยังไม่ได้เริ่มแชร์หน้าต่าง';
  }
});
stopButton.addEventListener('click', stopLive);
manualButton.addEventListener('click', async () => {
  if (busy) { status.textContent = 'กำลังอ่านภาพ กรุณารอสักครู่'; return; }
  clearTimeout(liveTimer);
  const stream = liveStream;
  if (stream) await liveLoop(stream);
});
window.addEventListener('pagehide', stopLive);
