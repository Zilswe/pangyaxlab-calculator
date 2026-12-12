import { locateWindHud, arrowConfidence } from './hud-locator.mjs';
import { angularError, calibrationHistory, parseReference } from './calibration.mjs';
import { cropBounds, detectWindArrow } from './vision.mjs';
import { loadScreenshot } from './image-loader.mjs';

const byId = id => document.getElementById(id);
const fileInput = byId('file');
const preview = byId('preview');
const crop = byId('crop');
const photoControls = byId('photo-controls');
const [cx, cy, radius] = ['cx', 'cy', 'radius'].map(byId);
const status = byId('status');
const angle = byId('angle');
const quality = byId('quality');
const legend = byId('legend');
const debug = byId('debug');
const errors = {
  EMPTY_FILE: 'ไฟล์ว่าง',
  IMAGE_DECODE: 'เบราว์เซอร์เปิดภาพนี้ไม่ได้ ลองใช้ภาพหน้าจอ PNG หรือ JPEG',
  IMAGE_DIMENSIONS: 'อ่านขนาดภาพไม่ได้',
  IMAGE_TIMEOUT: 'โหลดภาพนานเกินไป ลองเลือกภาพใหม่',
  FILE_TIMEOUT: 'อ่านไฟล์นานเกินไป ลองเลือกภาพใหม่',
  FILE_READ: 'เบราว์เซอร์อ่านไฟล์ไม่ได้',
  CANVAS_CONTEXT: 'เปิด Canvas สำหรับวาดภาพไม่ได้',
  CANVAS_DRAW: 'วาดหรืออ่านพิกเซลจาก Canvas ไม่สำเร็จ',
  CANVAS_EMPTY: 'Canvas ไม่มีพิกเซลภาพที่มองเห็น ลองใช้ PNG หรือ JPEG',
  HUD_RING: 'ไม่พบขอบวงลม ลองปรับกรอบเอง',
  HUD_ARROW: 'พบวงกลม แต่ลูกศรด้านในไม่ชัด ลองปรับกรอบเอง',
  HUD_AMBIGUOUS: 'ตำแหน่งวงลมยังไม่แน่ชัด ลองปรับกรอบเอง',
  ARROW_QUALITY: 'หลักฐานการแยกหัวและท้ายยังไม่พอ',
  ARROW_MASK: 'ไม่พบกลุ่มพิกเซลลูกศรที่พอดี ลองเลื่อนวงให้ตรงกับวงลม',
  ARROW_AXIS: 'รูปทรงสั้นหรือไม่ชัด ลองปรับขนาดครอป',
  ARROW_TIP: 'แยกหัวและท้ายลูกศรไม่ได้จากพิกเซลในภาพนี้',
};
let current;
let revision = 0;
let frame = 0;
let prediction = null;
const confidence = byId('confidence');
const referenceInput = byId('reference');
const save = byId('save-sample');
const saveStatus = byId('save-status');
const samples = calibrationHistory({
  getItem: key => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
});
const findFrame = document.createElement('canvas');
const snapshot = document.createElement('canvas');
snapshot.width = snapshot.height = 112;

function showCalibration() {
  const reference = referenceInput.validity.badInput ? NaN : parseReference(referenceInput.value);
  const error = angularError(prediction?.predicted, reference);
  const text = Number.isNaN(reference) ? 'กรอกมุมอ้างอิงระหว่าง 0° ถึง 360°' :
    error === null ? 'Unverified · ยังไม่มีมุมอ่านและมุมอ้างอิงครบ' :
      `มุมอ้างอิง ${reference}° · Angular Error ${error.toFixed(1)}°`;
  byId('calibration-status').textContent = text;
  save.disabled = !prediction || Number.isNaN(reference);
}

function showHistory() {
  const rows = samples.list().map(sample => {
    const row = document.createElement('div');
    row.className = 'sample';
    const image = document.createElement('img');
    image.src = sample.crop;
    image.alt = 'ภาพครอปตัวอย่างสอบเทียบ';
    const details = document.createElement('p');
    const error = angularError(sample.predicted, sample.reference);
    details.textContent = `อ่าน ${sample.predicted.toFixed(1)}° · ความมั่นใจ ${sample.confidence}/100 · ` +
      (error === null ? 'Unverified' : `อ้างอิง ${sample.reference}° · Error ${error.toFixed(1)}°`);
    row.append(image, details);
    return row;
  });
  byId('calibration-history').replaceChildren(...rows);
}

referenceInput.addEventListener('input', showCalibration);
save.addEventListener('click', () => {
  if (save.disabled) return;
  try {
    samples.add({ ...prediction, reference: parseReference(referenceInput.value), crop: snapshot.toDataURL('image/jpeg', 0.8) });
    saveStatus.textContent = 'บันทึกตัวอย่างในเบราว์เซอร์แล้ว';
    showHistory();
  } catch {
    saveStatus.textContent = '[LOCAL_STORAGE] เบราว์เซอร์บันทึกตัวอย่างไม่ได้';
  }
});
showHistory();

function report(state, message) {
  status.dataset.state = state;
  status.textContent = message;
}

function clearResult(message) {
  angle.textContent = message;
  quality.textContent = '—';
  debug.textContent = '';
  legend.hidden = true;
  confidence.textContent = '—';
  prediction = null;
  showCalibration();
}

function errorLabel(error) {
  return `[${error.message}] ${errors[error.message] ?? 'เกิดข้อผิดพลาดระหว่างโหลดหรือวาดภาพ'}`;
}

function context(canvas, options) {
  const ctx = canvas.getContext('2d', options);
  if (!ctx) throw new Error('CANVAS_CONTEXT');
  return ctx;
}

function outline(ctx, { head, tail }) {
  const bearing = Math.atan2(head.y - tail.y, head.x - tail.x);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ffeb42';
  ctx.beginPath();
  ctx.moveTo(tail.x, tail.y);
  ctx.lineTo(head.x, head.y);
  ctx.lineTo(head.x - 13 * Math.cos(bearing - 0.5), head.y - 13 * Math.sin(bearing - 0.5));
  ctx.moveTo(head.x, head.y);
  ctx.lineTo(head.x - 13 * Math.cos(bearing + 0.5), head.y - 13 * Math.sin(bearing + 0.5));
  ctx.stroke();
  ctx.fillStyle = '#ffeb42';
  ctx.beginPath();
  ctx.arc(head.x, head.y, 4, 0, 2 * Math.PI);
  ctx.fill();
  ctx.fillStyle = '#ffa338';
  ctx.beginPath();
  ctx.arc(tail.x, tail.y, 4, 0, 2 * Math.PI);
  ctx.fill();
}

function setCrop(point, width, height) {
  cx.value = point.x / width * 100;
  cy.value = point.y / height * 100;
  radius.value = point.r / width * 114;
}

function locate(image, width, height) {
  const scale = Math.min(1, 680 / Math.max(width, height));
  findFrame.width = Math.max(1, Math.round(width * scale));
  findFrame.height = Math.max(1, Math.round(height * scale));
  const ctx = context(findFrame, { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, findFrame.width, findFrame.height);
  const pixels = ctx.getImageData(0, 0, findFrame.width, findFrame.height);
  if (!pixels.data.some((value, index) => index % 4 === 3 && value > 0)) throw new Error('CANVAS_EMPTY');
  return locateWindHud(pixels);
}

function render(image, auto = false) {
  const { naturalWidth: width, naturalHeight: height } = image;
  clearResult('ทิศยังไม่แน่ชัด');
  saveStatus.textContent = '';
  const scale = Math.min(1, 1200 / Math.max(width, height));
  preview.width = Math.max(1, Math.round(width * scale));
  preview.height = Math.max(1, Math.round(height * scale));
  const previewContext = context(preview);
  try {
    previewContext.drawImage(image, 0, 0, preview.width, preview.height);
  } catch {
    throw new Error('CANVAS_DRAW');
  }

  const hud = auto ? locate(image, width, height) : null;
  const candidate = hud?.selected ?? hud?.ranked[0];
  if (candidate) setCrop(candidate, findFrame.width, findFrame.height);
  photoControls.hidden = false;
  report('ready', `โหลดภาพสำเร็จ · ${width} × ${height}`);
  if (hud?.reason) {
    photoControls.open = true;
    crop.hidden = true;
    quality.textContent = `[${hud.reason}] ${errors[hud.reason]}`;
    if (hud.ranked.length) confidence.textContent = 'ต่ำ · ยังเลือกตำแหน่งไม่ได้';
    debug.textContent = `ตัวเลือกที่พบ ${hud.ranked.length}`;
    return;
  }

  const bounds = cropBounds(width, height, cx.valueAsNumber, cy.valueAsNumber, radius.valueAsNumber);
  const cropContext = context(crop, { willReadFrequently: true });
  let pixels;
  try {
    cropContext.clearRect(0, 0, crop.width, crop.height);
    cropContext.drawImage(image, bounds.x, bounds.y, bounds.size, bounds.size, 0, 0, crop.width, crop.height);
    pixels = cropContext.getImageData(0, 0, crop.width, crop.height);
  } catch {
    throw new Error('CANVAS_DRAW');
  }
  if (!pixels.data.some((value, index) => index % 4 === 3 && value > 0)) throw new Error('CANVAS_EMPTY');
  previewContext.strokeStyle = '#ffeb42';
  previewContext.lineWidth = 2;
  previewContext.strokeRect(bounds.x * scale, bounds.y * scale, bounds.size * scale, bounds.size * scale);
  const arrow = detectWindArrow(pixels);
  const shape = arrowConfidence(arrow);
  const score = auto ? (shape + candidate.score) / 2 : shape;
  const reason = arrow.reason ?? (score < 0.55 ? 'ARROW_QUALITY' : null);
  crop.hidden = false;
  debug.textContent = `${auto ? 'ครอปอัตโนมัติ' : 'ครอปเอง'} ${bounds.size} × ${bounds.size} ที่ ${bounds.x}, ${bounds.y} · พิกเซลลูกศร ${arrow.pixels}`;
  confidence.textContent = `${Math.round(score * 100)}/100`;
  if (reason) {
    photoControls.open = true;
    quality.textContent = `[${reason}] ${errors[reason]}`;
    return;
  }
  if (auto) photoControls.open = false;
  angle.textContent = `${arrow.degrees.toFixed(1)}°`;
  quality.textContent = 'ตรวจพบหัวและท้ายในภาพ';
  legend.hidden = false;
  context(snapshot).drawImage(crop, 0, 0, snapshot.width, snapshot.height);
  prediction = { predicted: arrow.degrees, confidence: Math.round(score * 100), mode: auto ? 'auto' : 'manual' };
  showCalibration();
  outline(cropContext, arrow);
}

fileInput.addEventListener('change', async () => {
  const file = fileInput.files[0];
  if (!file) return;
  fileInput.value = '';
  const run = ++revision;
  current?.dispose();
  current = null;
  photoControls.hidden = crop.hidden = true;
  referenceInput.value = '';
  report('loading', `กำลังโหลด ${file.name}`);
  clearResult('กำลังโหลดภาพ');
  try {
    current = await loadScreenshot(file, image => {
      if (run !== revision) throw new Error('STALE');
      render(image, true);
    });
  } catch (error) {
    if (run !== revision) return;
    report('error', errorLabel(error));
    clearResult('โหลดภาพไม่สำเร็จ');
  }
});

function refreshCrop(auto = false) {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    if (!current) return;
    try {
      render(current.image, auto);
    } catch (error) {
      report('error', errorLabel(error));
      crop.hidden = true;
      clearResult('ครอปภาพไม่สำเร็จ');
    }
  });
}

for (const input of [cx, cy, radius]) input.addEventListener('input', () => refreshCrop());
byId('manual-read').addEventListener('click', () => refreshCrop());
byId('retry-auto').addEventListener('click', () => refreshCrop(true));
preview.addEventListener('click', event => {
  const bounds = preview.getBoundingClientRect();
  cx.value = (event.clientX - bounds.left) / bounds.width * 100;
  cy.value = (event.clientY - bounds.top) / bounds.height * 100;
  refreshCrop();
});
