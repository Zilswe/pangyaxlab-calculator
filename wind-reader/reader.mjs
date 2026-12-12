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
  ARROW_MASK: 'ไม่พบกลุ่มพิกเซลลูกศรที่พอดี ลองเลื่อนวงให้ตรงกับวงลม',
  ARROW_AXIS: 'รูปทรงสั้นหรือไม่ชัด ลองปรับขนาดครอป',
  ARROW_TIP: 'แยกหัวและท้ายลูกศรไม่ได้จากพิกเซลในภาพนี้',
};
let current;
let revision = 0;
let frame = 0;

function report(state, message) {
  status.dataset.state = state;
  status.textContent = message;
}

function clearResult(message) {
  angle.textContent = message;
  quality.textContent = '—';
  debug.textContent = '';
  legend.hidden = true;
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
  ctx.fillStyle = '#ffa338';
  ctx.beginPath();
  ctx.arc(tail.x, tail.y, 4, 0, 2 * Math.PI);
  ctx.fill();
}

function render(image) {
  const { naturalWidth: width, naturalHeight: height } = image;
  const bounds = cropBounds(width, height, cx.valueAsNumber, cy.valueAsNumber, radius.valueAsNumber);
  const scale = Math.min(1, 1200 / Math.max(width, height));
  preview.width = Math.max(1, Math.round(width * scale));
  preview.height = Math.max(1, Math.round(height * scale));
  const previewContext = context(preview);
  const cropContext = context(crop, { willReadFrequently: true });
  let pixels;
  try {
    previewContext.drawImage(image, 0, 0, preview.width, preview.height);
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
  photoControls.hidden = crop.hidden = false;
  report('ready', `โหลดภาพสำเร็จ · ${width} × ${height}`);
  debug.textContent = `ครอป ${bounds.size} × ${bounds.size} ที่ ${bounds.x}, ${bounds.y} · พิกเซลลูกศร ${arrow.pixels}`;
  legend.hidden = Boolean(arrow.reason);
  if (arrow.reason) {
    angle.textContent = 'ทิศยังไม่แน่ชัด';
    quality.textContent = `[${arrow.reason}] ${errors[arrow.reason]}`;
    return;
  }
  angle.textContent = `${arrow.degrees.toFixed(1)}°`;
  quality.textContent = 'ตรวจพบหัวและท้ายในภาพ · ยังไม่มีมุมเกมสำหรับเทียบ';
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
  report('loading', `กำลังโหลด ${file.name}`);
  clearResult('กำลังโหลดภาพ');
  try {
    current = await loadScreenshot(file, image => {
      if (run !== revision) throw new Error('STALE');
      render(image);
    });
  } catch (error) {
    if (run !== revision) return;
    report('error', errorLabel(error));
    clearResult('โหลดภาพไม่สำเร็จ');
  }
});

function refreshCrop() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    if (!current) return;
    try {
      render(current.image);
    } catch (error) {
      report('error', errorLabel(error));
      crop.hidden = true;
      clearResult('ครอปภาพไม่สำเร็จ');
    }
  });
}

for (const input of [cx, cy, radius]) input.addEventListener('input', refreshCrop);
preview.addEventListener('click', event => {
  const bounds = preview.getBoundingClientRect();
  cx.value = (event.clientX - bounds.left) / bounds.width * 100;
  cy.value = (event.clientY - bounds.top) / bounds.height * 100;
  refreshCrop();
});
