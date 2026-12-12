import { createRealAnalyzer } from '../real-regression.mjs';
import { angularError } from '../calibration.mjs';
import { formatPB4 } from './calculator-v1.5/result-format.mjs';
import { inspectShotHud } from './hud-capture.mjs';
import { compareShots, manualWind, screenshotWind } from './integration.mjs';

const byId = id => document.getElementById(id);
const form = byId('shot');
const file = byId('photo');
const photoStatus = byId('photo-status');
const preview = byId('photo-preview');
const resultStatus = byId('result-status');
const handedness = byId('handedness');
const conditions = byId('confirm-conditions');
const workbooks = new Map();
let reading = null;
let revision = 0;
let photoRevision = 0;
let modeSource = '';
let autoShot = false;
let rangeEdited = false;
let detectedMode = null;
const lastOcr = new Map();
const resetPhotoValues = byId('reset-photo-values');
const autofilled = new Map();
const edited = new Set();
const formOcr = { distance: 'y', elevation: 'm', club: '', wind: 'm' };
const ocrReason = {
  OCR_EMPTY: 'ไม่พบตัวอักษร', OCR_LOW_CONFIDENCE: 'ความมั่นใจต่ำ',
  OCR_INVALID_FORMAT: 'รูปแบบไม่ตรงกับค่าบน HUD', OCR_UNSUPPORTED_LAYOUT: 'ยังไม่มีกรอบ HUD สำหรับภาพขนาดนี้',
  OCR_WORKER_INIT: 'โหลดไลบรารี Worker หรือไฟล์ภาษาไม่สำเร็จ', OCR_FIELD_FAILED: 'ประมวลผลช่องนี้ไม่สำเร็จ',
  OCR_CLUB_CONFLICT: 'ผลอ่านไม้จากหลายกรอบขัดกัน',
  IMAGE_DECODE: 'เปิดไฟล์ภาพไม่สำเร็จ', EMPTY_FILE: 'ไฟล์ภาพว่าง',
};

function prepareOcr() {
  edited.clear();
  for (const [name, value] of autofilled) {
    if (form.elements[name].value === value) form.elements[name].value = '';
  }
  for (const name of Object.keys(formOcr)) {
    const status = byId('ocr-' + name);
    status.textContent = 'Reading';
    status.dataset.state = 'reading';
  }
  autofilled.clear();
}

function showOcrField(name, reading) {
  const status = name === 'range' ? byId('club-distance-status') : byId('ocr-' + name);
  const label = name === 'range' ? 'ระยะไม้บนจอ (OCR) · ' : '';
  status.title = reading.raw ? `OCR: ${reading.raw} · ${Math.round(reading.confidence)}` : '';
  status.dataset.state = reading.value === null ? 'failed' : 'detected';
  if (reading.value === null) {
    status.textContent = `${label}Failed [${reading.reason}] · ${ocrReason[reading.reason] ?? 'ตรวจภาพไม่ได้'}`;
    return;
  }
  const unit = name === 'range' ? 'y' : formOcr[name];
  status.textContent = `${label}Detected ${reading.value}${unit} · คะแนน OCR ${Math.round(reading.confidence)}${reading.consensus ? ' · ตรวจซ้ำตรงกัน' : ''}`;
  if (name === 'range') {
    displayedDistance.value = reading.value;
    if (detectedMode === 'normal' && form.elements.mode.value === 'normal' &&
        Number.isInteger(reading.value) && reading.value > 0 &&
        !form.elements.normal.value && !edited.has('normal')) {
      form.elements.normal.value = String(reading.value);
      autofilled.set('normal', form.elements.normal.value);
      status.textContent += ' · เติมระยะ Normal แล้ว';
      invalidate();
    }
    updateShotFields();
    return;
  }
  const field = form.elements[name];
  if (field.value !== '' || edited.has(name)) {
    status.textContent += ' · คงค่าที่กรอกเอง';
    return;
  }
  field.value = String(reading.value);
  autofilled.set(name, field.value);
  invalidate();
}
const displayedDistance = byId('displayed-distance');
const useDisplayed = byId('use-displayed-distance');
const modeLabel = value => value === 'power' ? 'Power Shot' : 'Normal';

function updateShotFields() {
  const showPower = form.elements.mode.value === 'power';
  byId('power-fields').hidden = !showPower;
  for (const key of ['powerBonus', 'card']) form.elements[key].disabled = !showPower;
  useDisplayed.disabled = form.elements.mode.value !== 'normal' ||
    !(Number.isInteger(displayedDistance.valueAsNumber) && displayedDistance.valueAsNumber > 0);
}

displayedDistance.addEventListener('input', () => {
  rangeEdited = true;
  byId('club-distance-status').textContent = 'ระยะไม้บนจอ · แก้เอง';
  updateShotFields();
});
useDisplayed.addEventListener('click', () => {
  if (useDisplayed.disabled) return;
  form.elements.normal.value = displayedDistance.value;
  autofilled.delete('normal');
  edited.add('normal');
  invalidate();
});

function loadWorkbook(name) {
  if (!workbooks.has(name)) {
    const request = fetch(new URL(`./calculator-v1.5/${name}.json`, import.meta.url))
      .then(response => {
        if (!response.ok) throw new Error('Workbook unavailable');
        return response.json();
      }).catch(() => {
        workbooks.delete(name);
        return null;
      });
    workbooks.set(name, request);
  }
  return workbooks.get(name);
}

const formatWind = wind => wind ? `หน้าปัด ${wind.dial.toFixed(1)}° · Excel ${wind.angle.toFixed(1)}° ${wind.windSide}` : '—';
const currentWinds = () => [manualWind(form.elements.manual.valueAsNumber),
  screenshotWind(reading, handedness.value)];

function invalidate() {
  revision++;
  const [manual, screenshot] = currentWinds();
  byId('converted').textContent = `มุมที่ส่งเข้าทดลอง ${formatWind(screenshot)}`;
  byId('manual-angle').textContent = formatWind(manual);
  byId('screenshot-angle').textContent = formatWind(screenshot);
  const difference = angularError(manual?.dial, screenshot?.dial);
  byId('angle-difference').textContent = `ผลต่างมุมหน้าปัดแบบวงกลม ${difference === null ? '—' : difference.toFixed(1) + '°'}`;
  byId('manual-result').textContent = '—';
  byId('screenshot-result').textContent = '—';
  byId('differences').textContent = 'ผลต่างจากการคำนวณ —';
  resultStatus.textContent = 'กดคำนวณเมื่อกรอกข้อมูลและตรวจมุมแล้ว';
  if (screenshot && conditions.checked && form.matches(':valid')) {
    const current = revision;
    queueMicrotask(() => {
      if (current === revision) void calculateResults();
    });
  }
}

function applyDetectedMode() {
  if (modeSource !== 'manual' && detectedMode) {
    form.elements.mode.value = detectedMode;
    modeSource = 'image';
    if (detectedMode === 'normal' && !form.elements.shot.value) {
      form.elements.shot.value = 'dunk';
      autoShot = true;
    }
  }
  updateShotFields();
  invalidate();
}

resetPhotoValues.addEventListener('click', () => {
  for (const name of ['normal', 'mode', 'shot', ...Object.keys(formOcr)]) form.elements[name].value = '';
  modeSource = '';
  autoShot = false;
  rangeEdited = false;
  displayedDistance.value = '';
  prepareOcr();
  applyDetectedMode();
  byId('mode-status').textContent = detectedMode ? `โหมดจากภาพ ${modeLabel(detectedMode)}` : 'โหมดจากภาพ Unverified';
  for (const [name, result] of lastOcr) showOcrField(name, result);
});

file.addEventListener('change', async () => {
  const image = file.files[0];
  if (!image) return;
  file.value = ''; // Permit reopening the same file without losing the displayed filename.
  byId('selected-photo').textContent = `ภาพที่กำลังใช้ · ${image.name}`;
  const current = ++photoRevision;
  // Clear the prior angle before any decoding so neither calculation path can reuse it.
  reading = null;
  detectedMode = null;
  lastOcr.clear();
  resetPhotoValues.disabled = true;
  if (modeSource === 'image') {
    form.elements.mode.value = '';
  }
  modeSource = '';
  if (autoShot) {
    form.elements.shot.value = '';
    autoShot = false;
  }
  rangeEdited = false;
  displayedDistance.value = '';
  byId('mode-status').textContent = 'กำลังตรวจโหมดจากภาพ';
  byId('club-distance-status').textContent = 'กำลังอ่านระยะไม้บนจอ';
  prepareOcr();
  updateShotFields();
  inspectShotHud(image, detection => {
    if (current !== photoRevision) return;
    const detected = detection.mode ? modeLabel(detection.mode) : `Unverified · ${detection.reason}`;
    detectedMode = detection.mode;
    applyDetectedMode();
    byId('mode-status').textContent = `โหมดจากภาพ ${detected}${modeSource === 'manual' ? ' · เครื่องคำนวณใช้โหมดที่เลือกเอง' : ''}`;
  }, (name, result) => {
    if (current !== photoRevision) return;
    lastOcr.set(name, result);
    if (result.value !== null) resetPhotoValues.disabled = false;
    if (name === 'range' && rangeEdited) return;
    showOcrField(name, result);
  }, () => current === photoRevision).catch(error => {
    if (current !== photoRevision) return;
    const reason = error.message === 'EMPTY_FILE' ? 'EMPTY_FILE' : 'IMAGE_DECODE';
    if (reason !== 'EMPTY_FILE') console.warn('OCR_CAPTURE_FAILED', error);
    if (byId('mode-status').textContent === 'กำลังตรวจโหมดจากภาพ') {
      byId('mode-status').textContent = 'โหมดจากภาพ Unverified · เปิดภาพไม่สำเร็จ';
    }
    for (const name of Object.keys(formOcr)) showOcrField(name, { value: null, reason });
    if (!rangeEdited) showOcrField('range', { value: null, reason });
  });
  preview.replaceChildren();
  photoStatus.textContent = 'กำลังอ่านภาพ';
  byId('raw').textContent = 'มุมบนภาพ — · Detection Quality Score —';
  invalidate();
  // The V3.3 analyzer reuses its canvases. Give each selection its own analyzer.
  const analyzed = await createRealAnalyzer()(image);
  if (current !== photoRevision) return;
  reading = analyzed;
  const show = analyzed.status === 'Returned Angle';
  photoStatus.textContent = show ? 'อ่านหัว–ท้ายลูกศรได้บนภาพ · Unverified' :
    `Unable to determine angle [${analyzed.reason ?? analyzed.status}] · ใช้ช่องกรอกมุมเองได้`;
  byId('raw').textContent = `มุมบนภาพ ${show ? analyzed.currentAngle.toFixed(1) + '°' : '—'} · Detection Quality Score ${analyzed.score == null ? '—' : analyzed.score + '/100'}`;
  for (const [url, alt] of [[analyzed.thumb, 'ภาพย่อและกรอบครอป'], [analyzed.crop,
    show ? 'ภาพครอปพร้อมหัวสีเหลืองและท้ายสีส้ม' : 'ภาพครอปโดยไม่มีลูกศรคาดเดา']]) {
    if (!url) continue;
    const img = document.createElement('img');
    img.src = url;
    img.alt = alt;
    preview.append(img);
  }
  invalidate();
});

form.addEventListener('input', event => {
  const name = event.target.name;
  if (name === 'normal' || Object.hasOwn(formOcr, name)) {
    edited.add(name);
    autofilled.delete(name);
  }
  if (event.target === form.elements.mode) {
    modeSource = 'manual';
    byId('mode-status').textContent = `เครื่องคำนวณใช้โหมดที่เลือกเอง ${form.elements.mode.value ? modeLabel(form.elements.mode.value) : '—'}`;
  }
  if (event.target === form.elements.shot) autoShot = false;
  updateShotFields();
  invalidate();
});

function formatResult(result) {
  if (result.error) return result.error;
  return [
    `Power ${result.percent.toFixed(2)}% · Caliper ${result.caliper.toFixed(2)}y`,
    `PB ${result.pb.toFixed(3)} · PB/4 ${formatPB4(result.pb)} · Spin ${result.spin ?? '—'}`,
    result.aim ? `Estimated Aim ${result.aim.aimDegrees.toFixed(2)}° · ระยะข้าง ${result.aim.lateralYards.toFixed(2)}y` : '',
    `ตารางอ้างอิง ${result.source}`,
  ].filter(Boolean).join('\n');
}
const signed = (value, unit) => value === null ? '—' : `${value > 0 ? '+' : ''}${value.toFixed(2)}${unit}`;

form.addEventListener('submit', event => {
  event.preventDefault();
  void calculateResults();
});

async function calculateResults() {
  const current = ++revision;
  const [manual, screenshot] = currentWinds();
  const values = {
    club: form.elements.club.value, shot: form.elements.shot.value, mode: form.elements.mode.value,
    ...Object.fromEntries(['distance', 'elevation', 'wind', 'normal', 'powerBonus', 'card']
      .map(key => [key, form.elements[key].valueAsNumber])),
  };
  resultStatus.textContent = 'กำลังคำนวณ';
  const comparison = await compareShots(loadWorkbook, values, manual, screenshot);
  if (current !== revision) return;
  byId('manual-result').textContent = formatResult(comparison.manual);
  byId('screenshot-result').textContent = formatResult(comparison.screenshot);
  const d = comparison.difference;
  byId('differences').textContent = d ? [
    'ผลจากภาพลบผลจากมุมกรอกเอง',
    `Power ${signed(d.percent, ' จุด %')} · Caliper ${signed(d.caliper, 'y')} · PB ${signed(d.pb, '')}`,
    `Estimated Aim ${signed(d.aim, '°')} · Spin ${signed(d.spin, '')}`,
  ].join('\n') : 'ยังเปรียบเทียบผลลัพธ์ไม่ได้';
  resultStatus.textContent = 'Experimental · เปรียบเทียบโดยใช้ข้อมูลช็อตชุดเดียวกัน';
}
