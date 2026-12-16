import {selectBaselineAim} from './aim-baseline.mjs';
import {blueLagoon16, inspectWindHistory, recommendWindAim, windDiagnostics} from './adaptive-wind.mjs';
import { calculateC } from './c-engine.mjs';
import { negativeHeightCalibration } from './negative-height-calibration.mjs';
import {initAdaptiveCalibration} from './adaptive-calibration-ui.mjs';
import { renderComparison } from './wood-comparison.mjs';
import { createRealAnalyzer } from '../real-regression.mjs';
import { clubReferences } from './calculator-v1.5/club-profiles.mjs';
import { beyondNominalRange, engineRangeWarning, normalMismatch, normalProfile } from './shot-diagnostics.mjs';
import { createInputHistory } from './input-history.mjs';
import { formatPB4 } from './calculator-v1.5/result-format.mjs';
import { inspectShotHud } from './hud-capture.mjs';
import { sha256 } from './ocr-fingerprint.mjs';
import { initWindCrop } from './manual-wind-crop.mjs';
import { prepare, solve, modeFor, tomahawkAlternatives } from './unified.mjs';
import { initShotLearning } from './shot-learning-ui.mjs';
import { manualWind, screenshotWind } from './integration.mjs';
import { initSpecialShots } from './special-shot-ui.mjs';

const byId = id => document.getElementById(id);
void fetch(new URL('./build-info.json', import.meta.url), { cache: 'no-store' })
  .then(response => response.ok ? response.json() : null)
  .then(build => {
    if (/^[a-f0-9]{40}$/.test(build?.commit ?? '')) {
      byId('build-id').textContent = 'Build: ' + build.commit.slice(0, 12);
      byId('build-id').title = build.commit;
    }
  }).catch(() => {});
const form = byId('shot');
const file = byId('photo');
const specialSource = byId('special-result-source');
const freshSpecialInputs = new Set();
let gameImage;
const photoStatus = byId('photo-status');
const preview = byId('photo-preview');
const resultStatus = byId('result-status');
const handedness = byId('handedness');
const calculate = byId('calculate');
const output = byId('screenshot-result');
const excelDetails = byId('excel-details');
const negativeHeightToggle = byId('negative-height-enabled');
const negativeHeightResult = byId('negative-height-result');
let negativeHeightBaseline;
negativeHeightToggle.checked = false;
// Keep this toggle out of the calculator's general input handler. It only
// refreshes the experimental readout from the completed calculation.
negativeHeightToggle.addEventListener('input', event => event.stopPropagation());
negativeHeightToggle.addEventListener('change', renderNegativeHeight);

function renderNegativeHeight() {
  const measurement = negativeHeightCalibration(negativeHeightBaseline?.result,
    negativeHeightBaseline?.elevation, negativeHeightToggle.checked);
  negativeHeightResult.hidden = !measurement;
  negativeHeightResult.textContent = measurement ? [
    'Experimental · Negative Height Calibration',
    `Original Caliper ${measurement.original.toFixed(2)}y`,
    `Correction ${measurement.correction.toFixed(2)}y`,
    `Adjusted Caliper ${measurement.adjusted.toFixed(2)}y`,
  ].join('\n') : '';
}

const workbooks = new Map();
const slider = byId('dial-slider');
// undefined follows the image, null blocks malformed input, otherwise one manual bearing.
let manualSelection;
let reading = null;
let cropReading = null;
let revision = 0, timer, tableRequest;
let ironRange = 150;
const library = () => tableRequest ??= fetch(new URL('./physics.json',import.meta.url))
  .then(res=>res.json()).catch(err=>{tableRequest=null;throw err;});
function rangeFor(club) {
  return club==='6I'?ironRange:learning.current(club);
}
let photoRevision = 0;
let modeSource = '';
let rangeEdited = false;
let detectedMode = null;
const lastOcr = new Map();
const ocrAttempts = new Map();
const resetPhotoValues = byId('reset-photo-values');
const autofilled = new Map();
const edited = new Set();
const formOcr = { distance: 'y', elevation: 'm', club: '', wind: 'm' };
const history = createInputHistory(() => window.localStorage);
const historyFields = [...Object.keys(formOcr), 'normal'];
const clearHistory = byId('clear-history');
let normalClub = '';
let normalSource = '';
let historyRenderTimer;
const learning = initShotLearning(applyClubProfile, loadWorkbook, ()=>{
  adaptive.refresh();
  showWindHistory();
  void refresh(false);
});
const adaptive = initAdaptiveCalibration(learning.shots,formatResult);
showWindHistory();
const adaptiveWindToggle = byId('adaptive-wind-enabled');
// Using a trained correction is opt-in. Previous history and dismissals
// are kept, but the default Aim always comes from an original engine.
const aimPrefsKey = 'pangyaxlab.optionalAimModel.v1';
let aimPrefs = {enabled:false,dismissed:[]};
try {
  const saved = JSON.parse(localStorage.getItem(aimPrefsKey));
  const previous = JSON.parse(localStorage.getItem('pangyaxlab.oneShotAim.v1'));
  if (Array.isArray(previous?.dismissed)) aimPrefs.dismissed = previous.dismissed;
  if (typeof saved?.enabled==='boolean' && Array.isArray(saved.dismissed)) aimPrefs = saved;
} catch {}
adaptiveWindToggle.checked = aimPrefs.enabled;
byId('adaptive-wind-switch-state').textContent = aimPrefs.enabled ? 'ON' : 'OFF';
function saveAimPrefs(next) {
  aimPrefs = next;
  try { localStorage.setItem(aimPrefsKey,JSON.stringify(next)); } catch {}
}
// Keep the control mounted while inputs are invalidated or recalculated.
adaptiveWindToggle.addEventListener('input', event => event.stopPropagation());
adaptiveWindToggle.addEventListener('change', () => {
  saveAimPrefs({...aimPrefs,enabled:adaptiveWindToggle.checked});
  byId('adaptive-wind-switch-state').textContent = adaptiveWindToggle.checked ? 'ON' : 'OFF';
  invalidate();
  clearTimeout(timer);
  if (!calculate.disabled) void refresh(false);
});
const fieldCase = blueLagoon16;
byId('wind-field-case').textContent =
  `${fieldCase.course} · ${fieldCase.distance.toFixed(2)}y · ${fieldCase.elevation}m · ${fieldCase.speed}m · ${fieldCase.club} ${fieldCase.normal}y · Spin ${fieldCase.spin} · Caliper ${fieldCase.caliper.toFixed(2)}y · Excel ${fieldCase.excelAim.toFixed(2)}° / C ${fieldCase.cAim.toFixed(2)}° / ลงที่ ${fieldCase.actualAim.toFixed(2)}° · C Base ${fieldCase.base.toFixed(4)} · C ย้อนกลับที่รายงาน ≈ ${fieldCase.reportedC.toFixed(4)} · ยังไม่มีมุมลมจริงสำหรับตรวจซ้ำ`;
const showWindCrop = initWindCrop(byId, result => {
  manualSelection = undefined;
  cropReading = result;
  showWindReading(result, true);
  invalidate();
});

function historyKey(field) {
  return field === 'normal' ? 'normal:' + form.elements.club.value : field;
}

function renderHistory() {
  let hasHistory = false;
  for (const field of historyFields) {
    const valueList = byId('recent-' + field);
    valueList.replaceChildren(...history.recent(historyKey(field)).map(value => {
      hasHistory = true;
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.textContent = value;
      chip.addEventListener('click', () => {
        const input = form.elements[field];
        input.value = value;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      });
      return chip;
    }));
  }
  clearHistory.hidden = !hasHistory && !Object.keys(clubReferences).some(club => history.recent('normal:' + club).length);
}

function syncNormalForClub(club, manual) {
  if (club === normalClub) return;
  const input = form.elements.normal;
  const keepUnassigned = !normalClub && input.value !== '' && !autofilled.has('normal');
  normalClub = club;
  if (!keepUnassigned) {
    const fallback = club==='6I'?ironRange:club && (manual || detectedMode === 'normal')
      ? (manual ? rangeFor(club) : learning.confirmedCurrent(club)) : '';
    input.value = fallback;
    normalSource = fallback ? 'Profile' : '';
    autofilled.delete('normal');
    if (fallback) autofilled.set('normal', input.value);
    edited.delete('normal');
    byId('normal-status').textContent = fallback ? 'ระยะจากโปรไฟล์ไม้ที่บันทึกไว้ · ตรวจเทียบกับภาพนี้' : '';
  }
  renderHistory();
}

function recordManualInput(field) {
  history.record(historyKey(field), form.elements[field].value);
  renderHistory();
}

form.addEventListener('change', event => {
  const field = event.target.name;
  if (!historyFields.includes(field) || !edited.has(field)) return;
  history.record(historyKey(field), event.target.value);
  // Blur can happen during a tap on a neighboring button. Defer the layout
  // change so the new chips do not move that button before the tap completes.
  clearTimeout(historyRenderTimer);
  historyRenderTimer = setTimeout(renderHistory, 150);
});
clearHistory.addEventListener('click', () => {
  if (!window.confirm('ล้างประวัติค่ากรอกทั้งหมดในอุปกรณ์นี้หรือไม่?')) return;
  history.clear();
  renderHistory();
});
renderHistory();

const ocrReason = {
  OCR_EMPTY: 'ไม่พบตัวอักษร', OCR_LOW_CONFIDENCE: 'ความมั่นใจต่ำ',
  OCR_MASK_EMPTY: 'ไม่เหลือพิกเซลตัวอักษรหลังแยกสีในกรอบ',
  OCR_CROP_OUT_OF_BOUNDS: 'กรอบ OCR เกินขอบภาพ',
  OCR_INVALID_FORMAT: 'รูปแบบไม่ตรงกับค่าบน HUD', OCR_UNSUPPORTED_LAYOUT: 'ยังไม่มีกรอบ HUD สำหรับภาพขนาดนี้',
  OCR_WORKER_INIT: 'โหลดไลบรารี Worker หรือไฟล์ภาษาไม่สำเร็จ', OCR_FIELD_FAILED: 'ประมวลผลช่องนี้ไม่สำเร็จ',
  OCR_CLUB_INSUFFICIENT: 'หลักฐานจากกรอบป้ายไม้ยังไม่พอ',
  OCR_CLUB_CONFLICT: 'ผลอ่านไม้จากหลายกรอบขัดกัน',
  OCR_CRITICAL_CONFLICT: 'อ่านซ้ำได้ตัวเลขต่างกัน · ตรวจจากภาพแล้วกรอกเอง',
  OCR_DISTANCE_UNCERTAIN: 'ระยะหลุมยังไม่ชัด · ตรวจจากภาพแล้วกรอกเอง',
  OCR_ELEVATION_UNCERTAIN: 'ความสูงอ่านไม่ชัดหรืออาจถูกบัง · กรอกเมื่อเห็นค่าครบ',
  OCR_RANGE_CONFLICT: 'ระยะจากป้ายไม้และปลายเกจไม่ตรงกัน · ตรวจแล้วกรอกเอง',
  OCR_WIND_CONFLICT: 'ผลอ่านความเร็วลมจากหลายกรอบขัดกัน',
  OCR_WIND_NO_CONSENSUS: 'ยังอ่านตัวเลขพร้อมหน่วยซ้ำไม่ตรงกัน',
  IMAGE_DECODE: 'เปิดไฟล์ภาพไม่สำเร็จ', EMPTY_FILE: 'ไฟล์ภาพว่าง',
};

function prepareOcr() {
  edited.clear();
  byId('normal-status').textContent = '';
  for (const [name, value] of autofilled) {
    if (form.elements[name].value === value) form.elements[name].value = '';
  }
  autofilled.clear();
  if (!form.elements.normal.value) normalSource = '';
  if (!form.elements.club.value) normalClub = '';
  renderHistory();
  for (const name of Object.keys(formOcr)) fieldStatus(name);
}

function fieldStatus(name) {
  const status = name === 'range' ? byId('club-distance-status') : byId('ocr-' + name);
  const manual = name === 'range' ? rangeEdited
    : edited.has(name) || (form.elements[name].value !== '' && !autofilled.has(name));
  const result = lastOcr.get(name);
  const label = name === 'range' ? 'ระยะไม้บนจอ (OCR) · ' : '';
  const score = Number.isFinite(result?.confidence) ? Math.round(result.confidence) + '/100' : '—';
  const unit = name === 'range' ? 'y' : formOcr[name];
  const candidate = result?.candidate?.value ?? (name === 'distance' && !result?.auto ? result?.value : null);
  const pending = candidate != null && !manual && !autofilled.has(name);
  const reviewedWind = name === 'wind' && result?.value === null &&
    candidate != null && autofilled.get(name) === String(candidate) && !manual;
  const confirm = confirmOcrButtons.get(name);
  confirm.hidden = !pending;
  confirm.textContent = pending ? `ยืนยัน ${candidate}${unit} จากภาพ` : '';
  status.dataset.source = manual ? 'manual' : pending ? 'none' : result?.value != null || reviewedWind ? 'ocr' : 'none';
  status.dataset.state = result ? pending ? 'pending' : result.value === null && !reviewedWind ? 'failed' : 'detected' : 'reading';
  status.title = result?.raw ? `OCR: ${result.raw}` : '';
  const text = !result ? 'กำลังอ่านภาพ' : reviewedWind ? `ผู้ใช้ยืนยัน ${candidate}m จาก OCR`
    : result.value === null
    ? `${name === 'wind' && pending ? 'รอยืนยัน' : 'Failed'} [${result.reason}] · ${ocrReason[result.reason] ?? 'ตรวจภาพไม่ได้'}`
    : `${pending ? 'รอตรวจค่าจากภาพ' : 'Detected'} ${result.value}${unit}${result.consensus ? ' · ตรวจซ้ำตรงกัน' : ''}`;
  status.textContent = label + (manual ? 'Manual · กรอกเอง · ' : '') +
    (result ? `OCR ${text} · คะแนน ${score}` : manual && !photoRevision ? 'ยังไม่มีภาพ' : text);
}

function showOcrField(name, reading) {
  fieldStatus(name);
  if (reading.value === null) {
    if (name === 'range' && !form.elements.normal.value) {
      byId('normal-status').textContent = 'อ่านระยะไม่ได้ · กรอกระยะ Normal';
    }
    invalidate();
    return;
  }
  if (name === 'range') {
    if (rangeEdited) {
      showNormalMismatch(form.elements.normal.valueAsNumber);
      return;
    }
    displayedDistance.value = reading.value;
    const corroborated = reading.evidence === 'range-badge-and-gauge' &&
      lastOcr.get('club')?.value === form.elements.club.value;
    if (detectedMode === 'normal' && form.elements.mode.value === 'normal' &&
        (!lastOcr.get('club')?.value || lastOcr.get('club').value === form.elements.club.value) &&
        Number.isInteger(reading.value) && reading.value > 0 &&
        (!form.elements.normal.value || (normalSource === 'Profile' &&
          (corroborated || form.elements.normal.valueAsNumber === reading.value))) &&
        !edited.has('normal') && (corroborated || !upgradeObservation())) {
      form.elements.normal.value = String(reading.value);
      normalSource = 'OCR';
      autofilled.set('normal', form.elements.normal.value);
      byId('club-distance-status').textContent += ' · เติมระยะ Normal แล้ว';
      byId('normal-status').textContent = `OCR จากระยะบนจอ · คะแนน ${Math.round(reading.confidence)}/100`;
    }
    updateShotFields();
    invalidate();
    return;
  }
  if (name === 'distance' && !reading.auto) {
    invalidate();
    return;
  }
  const field = form.elements[name];
  if (field.value !== '' || edited.has(name)) {
    return;
  }
  field.value = String(reading.value);
  autofilled.set(name, field.value);
  if (name === 'club') syncNormalForClub(field.value, false);
  if (name === 'distance') fieldStatus(name);
  invalidate();
}

const confirmOcrButtons = new Map();
for (const name of [...Object.keys(formOcr), 'range']) {
  const confirm = name === 'distance' ? byId('confirm-distance') : document.createElement('button');
  confirm.type = 'button';
  confirm.hidden = true;
  if (name !== 'distance') {
    confirm.id = 'confirm-' + name;
    const status = name === 'range' ? byId('club-distance-status') : byId('ocr-' + name).closest('label');
    status.after(confirm);
  }
  confirmOcrButtons.set(name, confirm);
  confirm.addEventListener('click', () => {
    const result = lastOcr.get(name);
    const value = result?.candidate?.value ?? result?.value;
    if (value == null || confirm.hidden) return;
    const input = name === 'range' ? displayedDistance : form.elements[name];
    input.value = String(value);
    if (name === 'range') {
      input.dispatchEvent(new Event('input', { bubbles: true }));
      if (detectedMode === 'normal' && form.elements.mode.value === 'normal' && !edited.has('normal')) {
        form.elements.normal.value = String(value);
        normalSource = 'OCR';
        autofilled.set('normal', String(value));
        byId('normal-status').textContent = 'ระยะจากภาพที่ยืนยันสำหรับช็อตนี้';
      }
    }
    else {
      autofilled.set(name, input.value);
      edited.delete(name);
      if (name === 'club') syncNormalForClub(input.value, false);
      fieldStatus(name);
      if (result.value === null && name !== 'wind') byId('ocr-' + name).textContent += ` · ผู้ใช้ยืนยัน ${value}`;
    }
    updateShotFields();
    invalidate();
  });
}

const displayedDistance = byId('displayed-distance');
const useDisplayed = byId('use-displayed-distance');
const modeLabel = value => value === 'power' ? 'Power Shot' : 'Normal';

const diagnosticField = byId('ocr-diagnostic-field');
function renderOcrOutcome() {
  const name = diagnosticField.value;
  const verdict = lastOcr.get(name);
  const isRange = name === 'range';
  const input = form.elements[isRange ? 'normal' : name];
  const source = !input.value ? '—' : isRange ? normalSource :
    autofilled.has(name) ? 'OCR' : 'Manual';
  byId('ocr-effective-value').textContent = `${isRange ? 'Normal ที่ใช้' : 'ค่าที่ใช้'} ${input.value || '—'} · Source: ${source}`;
  byId('ocr-diagnostic-verdict').textContent = !verdict ? 'กำลังรอผล OCR' : verdict.value !== null
    ? `OCR ผ่าน · ${verdict.value} · ${Math.round(verdict.confidence) || 0}/100`
    : `OCR งดเติม · ${verdict.reason}${verdict.candidate ? ' · ค่ารอยืนยัน ' + verdict.candidate.value : ''}${verdict.processingError ? ' · ' + verdict.processingError : ''}`;
}
function renderOcrDiagnostics() {
  const field = diagnosticField.value;
  renderOcrOutcome();
  byId('ocr-attempts').replaceChildren(...(ocrAttempts.get(field) ?? []).map(({ pixels, parsed, crop, originalCrop, layout, maskEmpty, options, psm, chars, pixelSha256 }, index) => {
    const figure = document.createElement('figure');
    const description = document.createElement('figcaption');
    const { x, y, width, height } = pixels;
    description.textContent = `รอบ ${index + 1} · ${layout} · X ${x}, Y ${y}, ${width}×${height} px · Raw: ${parsed.raw || '—'} · Candidate: ${parsed.value ?? '—'} · ${Math.round(parsed.confidence) || 0}/100 · ${maskEmpty ? 'OCR_MASK_EMPTY' : parsed.reason ?? 'รูปแบบผ่าน'}`;
    if (field === 'wind') {
      description.textContent += ` · PSM ${psm} · ${chars} · ${options?.leadingDigit ? 'แยกตัวเลข' : options?.rawColor ? 'สีต้นฉบับ' : 'กรองสี'}`;
      if (pixelSha256) description.textContent += ' · Decoded RGBA SHA-256: ' + pixelSha256;
    }
    figure.append(description);
    for (const [url, alt] of [[originalCrop, 'ภาพกรอบจากต้นฉบับ'], [crop, options?.rawColor ? 'ภาพสีสำหรับ OCR' : 'ภาพหลังแยกสีตัวอักษร']]) {
      if (!url) continue;
      const image = document.createElement('img');
      image.alt = alt;
      image.src = url;
      figure.append(image);
    }
    return figure;
  }));
}
diagnosticField.addEventListener('change', renderOcrDiagnostics);

function updateShotFields() {
  byId('shot-choice').hidden = false;
  useDisplayed.disabled = form.elements.mode.value !== 'normal' ||
    !(Number.isInteger(displayedDistance.valueAsNumber) && displayedDistance.valueAsNumber > 0);
}

displayedDistance.addEventListener('input', () => {
  rangeEdited = true;
  fieldStatus('range');
  updateShotFields();
});
useDisplayed.addEventListener('click', () => {
  if (useDisplayed.disabled) return;
  form.elements.normal.value = displayedDistance.value;
  normalSource = rangeEdited ? 'Manual' : 'OCR';
  if (rangeEdited) {
    autofilled.delete('normal');
    edited.add('normal');
    recordManualInput('normal');
  } else {
    autofilled.set('normal', form.elements.normal.value);
    edited.delete('normal');
  }
  byId('normal-status').textContent = 'เลือกใช้ระยะบนจอสำหรับช็อตนี้';
  invalidate();
});

function loadWorkbook(name) {
  if (!workbooks.has(name)) {
    const request = fetch(new URL((name==='woods'?'./':name.endsWith('-3w')?'../../manual-v1/':'./calculator-v1.5/')+name+'.json', import.meta.url))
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

function calculationInput() {
  const values = {
    club: form.elements.club.value, shot: form.elements.shot.value, mode: form.elements.mode.value,
    ...Object.fromEntries(['distance', 'elevation', 'wind', 'normal']
      .map(key => [key, form.elements[key].valueAsNumber])),
  };
  const fromImage = screenshotWind(cropReading ?? reading, handedness.value);
  const wind = manualSelection === undefined ? fromImage : manualSelection;
  const fields=form.elements;
  values.spin=fields.spinChoice.value===''&&!fields.spinChoice.validity.badInput?null:fields.spinChoice.valueAsNumber;
  values.card=fields.cardYards.valueAsNumber;
  values.powerBonus=fields.boost.valueAsNumber;
  values.aimSide=fields.aimSide.value;
  const photoRange = lastOcr.get('range')?.value ?? lastOcr.get('range')?.candidate?.value;
  const profileConflict = normalSource === 'Profile' && normalMismatch(values.normal, photoRange, detectedMode);
  const profilePending = normalSource === 'Profile' && detectedMode === 'normal' && !lastOcr.has('range');
  const holdProfile = profileConflict
    ? `ระยะจากภาพ ${photoRange}y ต่างจากโปรไฟล์ ${values.normal}y · ยืนยันระยะจากภาพหรือกรอกระยะที่ต้องการ`
    : profilePending ? 'กำลังตรวจระยะไม้จากภาพก่อนใช้โปรไฟล์' : '';
  return { values, wind, manual: Boolean(manualSelection), holdProfile };
}

function applyClubProfile(club, range) {
  form.elements.club.value = club;
  form.elements.club.dispatchEvent(new Event('input', { bubbles: true }));
  form.elements.normal.value = range;
  form.elements.normal.dispatchEvent(new Event('input', { bubbles: true }));
  normalSource = 'Profile';
  invalidate();
}

function upgradeObservation() {
  const club = form.elements.club.value;
  const detectedClub = lastOcr.get('club')?.value;
  const range = lastOcr.get('range')?.value;
  if (!club || club==='6I' || detectedMode !== 'normal' || form.elements.mode.value !== 'normal' ||
      (detectedClub && detectedClub !== club) || !Number.isSafeInteger(range) ||
      range <= 0 || range > 999 || range === learning.current(club)) return null;
  return { club, range };
}

byId('apply-upgrade').addEventListener('click', () => {
  const found = upgradeObservation();
  if (found) learning.confirmUpgrade(found.club, found.range);
});
byId('use-observed-normal').addEventListener('click', () => {
  const found = upgradeObservation();
  if (!found) return;
  form.elements.normal.value = found.range;
  normalSource = 'OCR';
  autofilled.set('normal', form.elements.normal.value);
  edited.delete('normal');
  byId('normal-status').textContent = 'ยืนยันระยะจากภาพสำหรับช็อตนี้';
  invalidate();
});

function showNormalMismatch(normal) {
  const upgrade = upgradeObservation();
  byId('upgrade-offer').hidden = !upgrade;
  byId('upgrade-caption').textContent = upgrade
    ? `ภาพอ่าน ${upgrade.club} ${upgrade.range}y · โปรไฟล์ปัจจุบัน ${learning.current(upgrade.club)}y` : '';
  const warning = byId('normal-mismatch');
  const imageNormal = lastOcr.get('range')?.value;
  warning.hidden = !normalMismatch(normal, imageNormal, detectedMode);
  warning.textContent = warning.hidden ? '' : `ภาพอ่านระยะ Normal ${imageNormal}y แต่ช่องคำนวณมี ${normal}y · ตรวจระยะก่อนตี`;

}

function showShotDiagnostics(values) {
  const { club, normal, distance, mode } = values;
  const profile = values.shot==='dunk' && ![20,30].includes(values.spin) ? normalProfile(values) : null;
  const current = club && club!=='6I' ? learning.current(club) : null;
  byId('normal-used').textContent = Number.isFinite(normal)
    ? `Normal ที่ใช้ ${club ? club + ' · ' : ''}${normal}y${profile ? ` · ${profile.type} (${profile.source})` : ''}` +
      (current && current !== normal ? ` · ต่างจากโปรไฟล์ปัจจุบัน ${current}y` : '') : '';
  showNormalMismatch(normal);

  const reach = byId('reach-warning');
  reach.hidden = mode !== 'normal' || !beyondNominalRange(distance, normal);
  reach.textContent = reach.hidden ? '' : 'ระยะหลุมเกินระยะ Normal ของไม้ โปรดตรวจช่วงสูตรและผลของลมกับความสูง';
}

function cEngineFor(values, wind) {
  const manualC = id => {
    const field = byId(id);
    return field.value==='' && !field.validity.badInput ? 0 : field.valueAsNumber;
  };
  return calculateC({...values,speed:values.wind,angle:wind?.angle,
    heightAdjustment:manualC('c-height'),windAdjustment:manualC('c-wind')});
}

function showCEngine(values,wind,holdProfile) {
  const active = byId('aim-engine').value==='c';
  byId('c-controls').hidden = !active;
  const output = byId('c-result');
  output.hidden = !active;
  if (!active) {
    output.textContent = '';
    return;
  }
  if (holdProfile) {
    output.textContent = holdProfile;
    return;
  }
  const c = cEngineFor(values,wind);
  const directions = {left:'ซ้าย',right:'ขวา'};
  output.textContent = [
    'C Engine · Experimental · ใช้ระยะธงจริง',
    c.base==null?'':`C Base ${c.base.toFixed(4)} · C Final ${c.final.toFixed(4)}`,
    c.base==null?'':`เทียบไม้ 274/280 ตามสัดส่วนระยะ · ${values.club!=='1W'?'ค่าประมาณข้ามชนิดไม้':'ค่าประมาณนอกคู่ระยะไม้ต้นฉบับ'}`,
    c.error ?? `ช่อง ${c.squares.toFixed(3)} · PB ${c.pb.toFixed(3)} · Side Distance ${c.lateral.toFixed(2)}y · Aim ${c.aim.toFixed(2)}° · ${directions[c.side]??'ทิศเล็งยังไม่ระบุ'}`,
  ].filter(Boolean).join('\n');
}

function specialInputs(values,wind) {
  return {...values,course:form.elements.course.value.trim(),hole:form.elements.hole.value.trim(),
    dial:wind?.dial,windSide:wind?.windSide?.toLowerCase()};
}

function canUseSpecial(values,wind,holdProfile) {
  if (holdProfile || !wind || !values.shot || !values.mode) return false;
  if (!gameImage) return true;
  const current = key => freshSpecialInputs.has(key) ||
    (autofilled.has(key) && autofilled.get(key) === form.elements[key].value);
  const normal = current('normal') || values.mode === 'power' &&
    [values.normal,values.powerBonus,values.card].every(Number.isFinite) &&
    lastOcr.get('range')?.value === values.normal + values.powerBonus + values.card;
  return normal && ['distance','elevation','wind','club'].every(current);
}

function showSpecialSource(source, detail = '') {
  specialSource.hidden = !source;
  specialSource.textContent = source + (detail ? ' · ' + detail : '');
}

function invalidate() {
  revision++;
  clearTimeout(timer);
  byId('comparison-grid').replaceChildren();
  byId('trace').textContent='';
  const { values, wind, manual, holdProfile } = calculationInput();
  showCEngine(values,wind,holdProfile);
  syncDial(wind,manual);
  const total=values.normal+values.card+values.powerBonus;
  byId('effective').textContent = values.club==='6I'?'Beam · 140–156y ทีละ 2y':Number.isFinite(total)?'Power Shot รวม '+total+'y':'ตรวจระยะและโบนัส';

  byId('wood-results').replaceChildren();
  showShotDiagnostics(values);
  const unsupported252 = values.club === '3W' && values.normal === 252 && values.mode === 'normal' && values.shot==='dunk' && values.spin!==20;
  byId('wood-comparison').hidden = !unsupported252;
  renderOcrOutcome();
  const windReading = cropReading ?? reading;
  byId('manual-fallback').hidden = !windReading || windReading.status === 'Returned Angle';
  form.elements.fallbackAngle.disabled = byId('manual-fallback').hidden;
  byId('axis-status').textContent = `TO + ${handedness.value === 'aligned' ? 'Aligned' : 'Mirrored'} · แกนยังไม่ยืนยัน`;
  byId('converted').textContent = wind
    ? `${manual ? 'มุมกรอกเอง ' : cropReading ? 'จากกรอบที่เลือก ' : ''}หน้าปัด ${wind.dial.toFixed(1)}° · Excel ${wind.angle.toFixed(1)}° ${wind.windSide}`
    : 'หน้าปัด — · Excel —';
  output.hidden = true;
  output.textContent = '';
  showSpecialSource('');
  byId('manual-aim-choice').hidden = false;
  excelDetails.hidden = true;
  excelDetails.textContent = '';
  byId('adaptive-wind-exclusions').hidden = true;
  byId('wind-current-rejects').replaceChildren();
  byId('adaptive-wind-status').textContent = '';
  byId('adaptive-wind-groups').textContent = '';
  negativeHeightBaseline = undefined;
  renderNegativeHeight();
  adaptive.update(null);
  learning.useShot(null);
  byId('tomahawk-alternatives').hidden = true;
  byId('tomahawk-alternatives').replaceChildren();
  byId('adaptive-candidates').hidden = true;
  const isReading = byId('selected-photo').textContent && (!reading || lastOcr.size < 5);
  const missing = [
    !values.mode && 'โหมด', !values.club && 'ไม้', !(values.distance > 0) && 'ระยะหลุม',
    !Number.isFinite(values.elevation) && 'ความสูง', !Number.isFinite(values.wind) && 'ความเร็วลม',
    !(Number.isInteger(values.normal) && values.normal > 0) && 'ระยะ Normal', !wind && 'มุมลม',
  ].filter(Boolean);
  const lookup = specialInputs(values,wind);
  const specialMatch = canUseSpecial(values,wind,holdProfile) && specialLibrary.find(lookup);
  const formula = specialMatch ? null : prepare(values);
  specialLibrary.showIncomplete(lookup,byId('special-lookup-gaps'));
  calculate.disabled = Boolean(!specialMatch && (formula.error || !wind || holdProfile));
  resultStatus.textContent = values.mode==='power' && !values.shot ? 'Power Shot ยังไม่รองรับการเลือกท่าอัตโนมัติ · เลือก Tomahawk หรือ Spike' :
    specialMatch ? 'พร้อมใช้ผลจากคลังช็อต' :
    unsupported252 ? 'Unsupported · 3W 252y ไม่มีสูตรยืนยันสำหรับ Spin 0–11 · รองรับ 240y เท่านั้น · เปิดเทียบใน Advanced Settings' :
    holdProfile ? holdProfile :
    !calculate.disabled ? 'พร้อมคำนวณ' :
    isReading ? 'กำลังอ่านภาพ' :
    !byId('selected-photo').textContent && !wind ? 'เลือกภาพเกมเพื่อเริ่ม' :
    missing.length ? `กรอกข้อมูลที่ขาด · ${missing.join(', ')}` : formula?.error;
  if(!calculate.disabled || (byId('compare-all').open && wind && !holdProfile))
    timer=setTimeout(()=>refresh(false),180);
  else if (gameImage && !isReading || wind && values.shot && values.mode)
    showSpecialSource('Insufficient Data', !lookup.course || !lookup.hole
      ? 'กรอกสนามและหลุมเพื่อค้นคลัง' : 'ตรวจค่าที่ขาดหรือยังไม่ได้ยืนยัน');
}

function applyDetectedMode() {
  if (modeSource !== 'manual' && detectedMode) {
    form.elements.mode.value = detectedMode;
    modeSource = 'image';
    if (detectedMode === 'normal') {
      form.elements.shot.value = form.elements.club.value==='6I'?'beam':'dunk';
      restoreConfirmedNormal();
    }
  }
  updateShotFields();
  invalidate();
}

function restoreConfirmedNormal() {
  const club = form.elements.club.value;
  const normal = form.elements.normal;
  if (!club || club==='6I' || normal.value || edited.has('normal')) return;
  const fallback = learning.confirmedCurrent(club);
  if (!fallback) return;
  normal.value = fallback;
  normalSource = 'Profile';
  autofilled.set('normal', normal.value);
  byId('normal-status').textContent = 'ระยะจากโปรไฟล์ไม้ที่บันทึกไว้ · ตรวจเทียบกับภาพนี้';
}

resetPhotoValues.addEventListener('click', () => {
  for (const name of ['normal', 'mode', 'shot', ...Object.keys(formOcr)]) form.elements[name].value = '';
  modeSource = '';
  normalClub = '';
  rangeEdited = false;
  displayedDistance.value = '';
  byId('retained-inputs').hidden = true;
  prepareOcr();
  applyDetectedMode();
  byId('mode-status').textContent = detectedMode ? `โหมดจากภาพ ${modeLabel(detectedMode)}` : 'โหมดจากภาพ Unverified';
  for (const [name, result] of lastOcr) showOcrField(name, result);
});

function showWindReading(result, manualCrop = false) {
  showReview(result);
  const show = result.status === 'Returned Angle';
  const original = result.originalCrop ?? (!show ? result.crop : null);
  const comparison = byId('dial-original');
  comparison.hidden = !original;
  if (original) comparison.src = original;
  else comparison.removeAttribute('src');
  if (!show) byId('manual-wind-dial').open = true;
  photoStatus.textContent = show
    ? `${manualCrop ? 'จากกรอบที่เลือก' : 'อ่านหัว–ท้ายลูกศรได้'} · มุมภาพ ${result.currentAngle.toFixed(1)}°`
    : `Unable to determine angle [${result.reason ?? result.status}] · เลือกกรอบหรือกรอกมุมเอง`;
  const bounds = result.bounds;
  const roi = bounds ? ` · กรอบ X ${bounds.x}, Y ${bounds.y}, ${bounds.size}×${bounds.size} px` : '';
  byId('raw').textContent = `มุมบนภาพ ${show ? result.currentAngle.toFixed(1) + '°' : '—'} · Detection Quality Score ${result.score == null ? '—' : result.score + '/100'}${roi}`;
}

function showHudCandidates(candidates) {
  byId('candidate-details').hidden = !candidates.length;
  byId('candidate-list').replaceChildren(...candidates.map(({ x, y, ring, backing, score, reason }) => {
    const item = document.createElement('li');
    const percent = value => Math.round(value * 100);
    item.textContent = `X ${percent(x)}% · Y ${percent(y)}% · ขอบ ${percent(ring)}/100 · พื้นในวง ${percent(backing)}/100 · คะแนนรวม ${score == null ? '—' : percent(score) + '/100'} · ${reason}`;
    return item;
  }));
}

file.addEventListener('change', async () => {
  const image = file.files[0];
  if (!image) return;
  gameImage = image;
  freshSpecialInputs.clear();
  form.elements.course.value = '';
  form.elements.hole.value = '';
  file.value = ''; // Permit reopening the same file without losing the displayed filename.
  byId('selected-photo').textContent = `ภาพที่กำลังใช้ · ${image.name}`;
  const current = ++photoRevision;
  // Clear the prior angle before any decoding so neither calculation path can reuse it.
  reading = null;
  cropReading = null;
  showHudCandidates([]);
  void showWindCrop(image);
  byId('dial-original').hidden = true;
  byId('dial-original').removeAttribute('src');
  detectedMode = null;
  lastOcr.clear();
  ocrAttempts.clear();
  byId('ocr-diagnostics').hidden = false;
  byId('ocr-image-size').textContent = 'กำลังถอดรหัสภาพ';
  const fileId = byId('ocr-file-id');
  fileId.textContent = `${image.type || 'ไม่ระบุชนิด'} · ${image.size} bytes`;
  void image.arrayBuffer().then(sha256).then(digest => {
    if (digest && current === photoRevision) fileId.textContent += ' · File SHA-256: ' + digest;
  }).catch(() => {});
  renderOcrDiagnostics();
  manualSelection = undefined;
  showReview(null);
  form.elements.manual.value = '';
  form.elements.fallbackAngle.value = '';
  resetPhotoValues.disabled = true;
  form.elements.mode.value = '';
  form.elements.shot.value = '';
  form.elements.spinChoice.value = '';
  modeSource = '';
  rangeEdited = false;
  displayedDistance.value = '';
  byId('mode-status').textContent = 'กำลังตรวจโหมดจากภาพ';
  byId('club-distance-status').textContent = 'กำลังอ่านระยะไม้บนจอ';
  prepareOcr();
  const retained = historyFields.filter(name => form.elements[name].value !== '');
  const retainedLabels = { distance: 'ระยะหลุม', elevation: 'ความสูง', wind: 'ความเร็วลม', club: 'ไม้', normal: 'ระยะ Normal' };
  byId('retained-inputs').hidden = !retained.length;
  byId('retained-inputs').textContent = retained.length ?
    `คงค่าที่กรอกไว้ก่อนเปลี่ยนภาพ · ${retained.map(name => retainedLabels[name]).join(', ')} · ตรวจว่าใช้กับภาพนี้ได้` : '';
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
    showOcrField(name, result);
    if (diagnosticField.value === name) renderOcrDiagnostics();
  }, () => current === photoRevision, attempt => {
    if (current !== photoRevision) return;
    if (!ocrAttempts.has(attempt.field)) ocrAttempts.set(attempt.field, []);
    ocrAttempts.get(attempt.field).push(attempt);
  }).catch(error => {
    if (current !== photoRevision) return;
    const reason = error.message === 'EMPTY_FILE' ? 'EMPTY_FILE' : 'IMAGE_DECODE';
    if (reason !== 'EMPTY_FILE') console.warn('OCR_CAPTURE_FAILED', error);
    if (byId('mode-status').textContent === 'กำลังตรวจโหมดจากภาพ') {
      byId('mode-status').textContent = 'โหมดจากภาพ Unverified · เปิดภาพไม่สำเร็จ';
    }
    for (const name of [...Object.keys(formOcr), 'range']) {
      const result = { value: null, reason };
      lastOcr.set(name, result);
      showOcrField(name, result);
    }
    renderOcrDiagnostics();
    invalidate();
  });
  preview.replaceChildren();
  photoStatus.textContent = 'กำลังอ่านภาพ';
  byId('raw').textContent = 'มุมบนภาพ — · Detection Quality Score —';
  invalidate();
  // The V3.3 analyzer reuses its canvases. Give each selection its own analyzer.
  const analyzed = await createRealAnalyzer({ adaptive: true, gameHud: true })(image);
  if (current !== photoRevision) return;
  reading = analyzed;
  byId('ocr-image-size').textContent = analyzed.width && analyzed.height
    ? `ขนาดหลังถอดรหัส ${analyzed.width}×${analyzed.height} px · สัดส่วน ${(analyzed.width / analyzed.height).toFixed(3)} · ${analyzed.width >= analyzed.height ? 'แนวนอน' : 'แนวตั้ง'}`
    : `ขนาดภาพไม่พร้อม · ${analyzed.reason ?? analyzed.status}`;
  const show = analyzed.status === 'Returned Angle';
  if (!cropReading) showWindReading(analyzed);
  showHudCandidates(analyzed.candidates ?? []);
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

form.addEventListener('change', event => {
  if (['manual','fallbackAngle'].includes(event.target.name) && manualSelection) {
    event.target.value = String(manualSelection.dial);
  }
});
form.addEventListener('input', event => {
  const name = event.target.name;
  if (name === 'normal' || Object.hasOwn(formOcr,name)) freshSpecialInputs.add(name);
  if (name === 'manual' || name === 'fallbackAngle') {
    const input = event.target;
    manualSelection = input.value === '' && !input.validity.badInput ? undefined : manualWind(input.valueAsNumber);
  }
  if (event.target === handedness) showReview(cropReading ?? reading);
  if (name === 'normal') {
    if(form.elements.club.value==='6I' && Number.isInteger(event.target.valueAsNumber) && event.target.valueAsNumber>0)
      ironRange=event.target.valueAsNumber;
    normalSource = event.target.value ? 'Manual' : '';
    byId('normal-status').textContent = 'กรอกเอง';
  }
  if (name === 'normal' || Object.hasOwn(formOcr, name)) {
    edited.add(name);
    autofilled.delete(name);
    if (name !== 'normal') fieldStatus(name);
  }
  if (name==='club') {
    const club=event.target.value;
    syncNormalForClub(club,true);
    if(club==='6I'||form.elements.shot.value==='beam'){
      form.elements.mode.value='normal';
      form.elements.shot.value=club==='6I'?'beam':'dunk';
      modeSource='manual';
    }
    form.elements.spinChoice.value='';
  }
  if(name==='shot'){
    form.elements.mode.value=modeFor(event.target.value);
    modeSource='manual';
    form.elements.spinChoice.value='';
  }
  if (event.target === form.elements.mode) {
    modeSource = 'manual';
    if(form.elements.mode.value!=='normal')form.elements.shot.value='';
    form.elements.spinChoice.value='';
    if (form.elements.mode.value === 'normal') {
      form.elements.shot.value = form.elements.club.value==='6I'?'beam':'dunk';
      restoreConfirmedNormal();
    }
    byId('mode-status').textContent = `เครื่องคำนวณใช้โหมดที่เลือกเอง ${form.elements.mode.value ? modeLabel(form.elements.mode.value) : '—'}`;
  }
  updateShotFields();
  invalidate();
});

function formatResult(result) {
  if (result.error) return result.error;
  return [
    `Power ${result.percent.toFixed(2)}% · Caliper ${result.caliper.toFixed(2)}y`,
    `PB ${result.pb.toFixed(3)} · PB/4 ${formatPB4(result.pb)} · Spin ${result.spin ?? '—'}`,
    result.aim ? `Estimated Aim ${result.aim.aimDegrees.toFixed(2)}° · ระยะข้าง ${result.aim.lateralYards.toFixed(2)}y` : '',
    result.familySpin ? 'ชุด Spin '+result.familySpin+' · ค่า Spin ข้างบนเป็นค่าดิบของสูตร' : '',
    'ทิศเล็ง '+({left:'ซ้าย',right:'ขวา'}[form.elements.aimSide.value]??'ยังไม่ระบุ')+' · เลือกเอง',
    `ตารางอ้างอิง ${result.source}`,
  ].filter(Boolean).join('\n');
}
function formatShotSummary(result, baseline, spin, adaptiveAim) {
  const number = (value, places, unit) => Number.isFinite(value) ? value.toFixed(places)+unit : '—';
  const aim = adaptiveAim ?? baseline?.aim;
  const side = baseline?.side;
  const excelLabel = baseline?.engine==='c' ? ' (Excel)' : '';
  return [
    `Caliper ${number(result.caliper,2,'y')}${excelLabel} · Power ${number(result.percent,2,'%')}${excelLabel}`,
    `Final Aim ${number(aim,2,'°')} · ทิศเล็ง ${{left:'ซ้าย',right:'ขวา'}[side]??'—'} · Spin ${result.spin ?? spin ?? '—'}`,
  ].join('\n');
}
form.addEventListener('submit', event => {
  event.preventDefault();
  clearTimeout(timer);
  void refresh(true);
});
byId('compare-all').addEventListener('toggle',()=>{if(byId('compare-all').open) invalidate();});
function recordingContext(input, wind, manual) {
  return {input,inputSources:{
    ...Object.fromEntries(['club','distance','elevation','wind'].map(field => [field,autofilled.has(field) ? 'OCR' : 'Manual'])),
    normal:normalSource || 'Manual',mode:modeSource === 'image' ? 'OCR' : 'Manual',windAngle:manual ? 'Manual' : 'OCR',
  },wind:{...wind,source:manual ? 'manual' : 'image',axis:handedness.value,
    imageAngle:(cropReading ?? reading)?.currentAngle ?? null}};
}

async function refresh(explicit) {
  const { values,wind,manual,holdProfile }=calculationInput();
  if(!wind||holdProfile)return;
  const match = canUseSpecial(values,wind,holdProfile) && specialLibrary.find(specialInputs(values,wind));
  if (match) {
    const {caliper,power,aim,aimSide,spin} = match.values;
    const {course,hole} = match.references[0];
    const source = `${match.source} · ${course} · หลุม ${hole}`;
    const references = match.references.slice(0,3).map(row => row.id).filter(Boolean);
    const result = {kind:'special',source,caliper,percent:power,spin,pb:null,aim:{aimDegrees:aim,side:aimSide}};
    output.textContent = formatShotSummary(result,{aim,side:aimSide},null);
    output.hidden = false;
    byId('manual-aim-choice').hidden = true;
    resultStatus.textContent = match.source === 'Exact Match' ? 'ใช้ค่าจากผลยิงจริง' : 'Experimental · ค่าประมาณจากช็อตสนามพิเศษ';
    showSpecialSource(source,`${match.count} ${match.source === 'Exact Match' ? 'รายการที่ตรงกัน' : 'เงื่อนไขที่บันทึก'}`+
      (references.length ? ' · '+references.join(', ')+(match.count>references.length ? ' …' : '') : ''));
    learning.useShot({...recordingContext({...values,aimSide,spin},wind,manual),result,candidates:[]});
    return;
  }
  const shot = prepare(values);
  const current=revision;
  if(explicit)resultStatus.textContent='กำลังคำนวณ';
  const {result,candidates}=await solve(loadWorkbook,library,values,wind);
  if(current!==revision)return;
  if(byId('compare-all').open) void compareConditions(values,wind,result,current);
  if(shot.error) {
    showSpecialSource('Insufficient Data','ข้อมูลไม่ครบหรือสูตรอยู่นอกช่วง');
    return;
  }
  byId('trace').textContent=result.source||result.error;
  adaptive.update({input:shot,wind,result});
  const preferred = byId('aim-engine').value;
  const tryC = preferred==='c' || result.error || !Number.isFinite(result.aim?.aimDegrees);
  const c = tryC ? cEngineFor(values,wind) : null;
  const baseline = selectBaselineAim(result,c,preferred);
  const fallback = baseline && baseline.engine!==preferred;
  const aimSource = baseline?.engine==='c' ? 'C Engine · Experimental' : 'Excel Engine (Original)';
  const spin = result.spin ?? values.spin;
  const shots = learning.shots();
  const recommendation = adaptiveWindToggle.checked
    ? recommendWindAim(shots,values,wind,baseline,spin,baseline?.engine ?? preferred,new Set(aimPrefs.dismissed))
    : {count:0,train:0,validation:0,reason:'ปิด Adaptive · คำนวณจากสูตรเดิมได้ทันที'};
  const adaptiveAim = recommendation.aim;

  const cEngine = baseline?.engine==='c' ? {base:c.base,final:c.final,height:c.heightAdjustment,
    wind:c.windAdjustment,squares:c.squares,pb:c.pb,lateral:c.lateral,aim:c.aim,side:c.side,spin:spin ?? null,adaptiveAim:adaptiveAim ?? null} : null;
  if (!result.error || candidates.length || cEngine)
    learning.useShot({...recordingContext(shot,wind,manual),result,candidates,cEngine,adaptiveAim});
  showCandidates(candidates);
  negativeHeightBaseline = {result, elevation: shot.elevation};
  renderNegativeHeight();
  excelDetails.textContent = ['Excel Engine (Original)',formatResult(result),
    ...(c && !result.error ? [`ช่องเทียบจาก PB ${(result.pb*.22).toFixed(3)} · Side Distance เดิม ${result.aim?.lateralYards.toFixed(2)??'—'}y`] : []),
  ].join('\n');
  excelDetails.hidden = false;
  const hasResult = !result.error || !!baseline;
  output.textContent = hasResult ? formatShotSummary(result,baseline,baseline?.engine==='c' ? values.spin : null,adaptiveAim) : '';
  output.hidden = !hasResult;
  showSpecialSource(hasResult ? 'Original Formula' : 'Insufficient Data',
    hasResult ? (aimSource + (adaptiveAim == null ? '' : ' · Adaptive Aim')) : 'ไม่มีค่าจากคลังหรือสูตรที่รองรับ');
  showAdaptiveWindEvidence(recommendation,baseline,adaptiveAim);
  if (result.error) {
    resultStatus.textContent = hasResult
      ? [fallback ? 'Aim สำรองจาก '+aimSource : aimSource,
         'Caliper และ Power จาก Excel ยังไม่พร้อม'].join(' · ')
      : result.error;
    if (values.shot === 'toma') void showTomahawkAlternatives(values,wind,current);
    if (engineRangeWarning(result.error)) {
      const reach = byId('reach-warning');
      reach.hidden = false;
      reach.textContent = 'ช็อตอยู่นอกช่วงที่สูตรรองรับ จึงยังประเมินระยะถึงหลุมไม่ได้';
    }
    return;
  }
  const source = manual ? 'มุมกรอกเอง' : 'แกนมุมภาพยังไม่ยืนยัน';
  resultStatus.textContent = fallback ? 'Aim สำรองจาก '+aimSource
    : baseline?.engine==='c' ? aimSource
    : 'พร้อมคำนวณ · '+(result.level || (result.anchors ? 'Experimental' : 'Excel-verified'))+' · '+source;
}

function renderWindRows(id,rows,empty) {
  byId(id).replaceChildren(...(rows.length ? rows : [empty]).map(line=>{
    const item=document.createElement('li');
    item.textContent=line;
    return item;
  }));
}

function showWindHistory() {
  const rows = inspectWindHistory(learning.shots());
  const usable = rows.filter(row=>row.engines?.length).length;
  byId('wind-history-count').textContent =
    `ประวัติทั้งหมด ${rows.length} · ข้อมูลใช้ได้ ${usable} · คัดออก ${rows.length-usable} ช็อต`;
  renderWindRows('wind-history-rows',rows.map(row=>
    `${row.id} · ${row.at ?? '—'} · ${row.club ?? '—'} ${row.normal ?? '—'}y · ลม ${row.speed ?? '—'}m · `+
    `Spin ${row.spin ?? '—'} · Actual Aim ${row.aim ?? '—'}° · `+
    (row.reason ?? `ใช้ได้กับ ${row.engines.join(' / ')} · มุมลมจริง ${row.dial}°`)),
    'ยังไม่มีประวัติใน Preview นี้ · นำเข้าไฟล์ JSON จากหน้าเดิมได้');
}

function showAdaptiveWindEvidence(evidence,baseline,adaptiveAim) {
  const active = adaptiveAim==null ? 'Original' : 'Adaptive';
  const status = adaptiveWindToggle.checked ? 'ON' : 'OFF';
  const currentRows = (evidence.rejects ?? []).map(({id,reason})=>`${id} · ${reason}`);
  renderWindRows('wind-current-rejects',currentRows,
    evidence.reason ?? 'ไม่มีรายการที่ถูกคัดออก');
  const exclusions = byId('adaptive-wind-exclusions');
  exclusions.replaceChildren(...Object.entries(evidence?.excluded ?? {}).map(([reason,count])=>{
    const item = document.createElement('li');
    item.textContent = `${reason} · ${count} ช็อต`;
    return item;
  }));
  exclusions.hidden = !exclusions.childElementCount;
  const measured = windDiagnostics(learning.shots());
  byId('adaptive-wind-groups').textContent = measured.length ? measured.map(group=>
    `${group.label} · ${group.count} ช็อต · C ย้อนกลับเฉลี่ย ${group.meanC.toFixed(4)} · MAE C ${group.mae.toFixed(3)}°`+
    (group.excelMae==null ? '' : ` · Excel ${group.excelMae.toFixed(3)}° (${group.excelCount})`)).join('\n')
    : 'ยังไม่มีผลยิงลงที่ระบุมุมลมจริงสำหรับวิเคราะห์';
  const angle = value=>Number.isFinite(value)?value.toFixed(3)+'°':'—';
  byId('adaptive-wind-status').textContent = [
    `Automatic Aim Calibration ${status} · สูตรที่ใช้ ${active}`,
    `ช็อตตรงโปรไฟล์ ${evidence.count} · ฝึก ${evidence.train} · ทดสอบอิสระ ${evidence.validation}`,
    evidence.reason ?? 'ผ่านเกณฑ์ MAE บนชุดทดสอบอิสระ',
    `Original Aim ${angle(baseline?.aim)} · Correction ${angle(adaptiveAim==null ? 0 : evidence.correction)} · Final Aim ${angle(adaptiveAim ?? baseline?.aim)}`,
    evidence.originalMae==null ? 'MAE ชุดทดสอบ —' :
      `MAE ชุดทดสอบ Original ${angle(evidence.originalMae)} → Adaptive ${angle(evidence.adaptiveMae)}`,
  ].join('\n');
}

async function showTomahawkAlternatives(values,wind,current) {
  let options;
  try {
    options = await tomahawkAlternatives(loadWorkbook,library,values,wind);
  } catch {
    return;
  }
  if (current !== revision || !options.length) return;
  const container = byId('tomahawk-alternatives');
  const heading = document.createElement('h2');
  heading.textContent = 'โปรไฟล์ Tomahawk อื่นที่คำนวณได้';
  const note = document.createElement('p');
  note.textContent = 'เลือกเมื่อไม้และโบนัสตรงกับอุปกรณ์ที่ใช้จริง · ผลจากสูตร Excel';
  container.append(heading,note);
  for (const {profile,result} of options) {
    const {club,normal,card,spin} = profile;
    const row = document.createElement('p');
    const label = document.createElement('button');
    label.type = 'button';
    label.textContent = `ใช้ ${club} ${normal}y · การ์ด +${card}y`;
    label.addEventListener('click', () => {
      if (current !== revision) return;
      const fields = form.elements;
      fields.club.value = club;
      fields.club.dispatchEvent(new Event('input',{bubbles:true}));
      fields.cardYards.value = card;
      fields.spinChoice.value = spin;
      fields.normal.value = normal;
      fields.normal.dispatchEvent(new Event('input',{bubbles:true}));
    });
    const detail = document.createElement('span');
    detail.textContent = ` Power ${result.percent.toFixed(2)}% · Caliper ${result.caliper.toFixed(2)}y · PB ${result.pb.toFixed(3)} · Aim ≈ ${result.aim.aimDegrees.toFixed(2)}° · Spin ${spin}`;
    row.append(label,detail);
    container.append(row);
  }
  container.hidden = false;
}

async function compareConditions(values,wind,baseline,current){
  const grid=byId('comparison-grid');
  const children=[];
  for(const club of ['1W','2W','3W','6I']){
    const normal=club===values.club?values.normal:rangeFor(club);
    for(const shot of club==='6I'?['beam']:['dunk','toma',...(club==='1W'?['spike']:[])]){
      const {result:r}=await solve(loadWorkbook,library,{...values,normal,club,shot,mode:modeFor(shot),spin:null},wind);
      if(current!==revision)return;
      const row=document.createElement('article');
      const title=document.createElement('strong');
      title.textContent=club+' '+normal+'y · '+({dunk:'Dunk',toma:'Tomahawk',spike:'Spike',beam:'Beam'})[shot];
      const detail=document.createElement('div');
      detail.textContent=r.error||[(r.level||(r.anchors?'Experimental':'Excel-verified')),
        ...[['Power %','percent'],['Caliper y','caliper'],['PB','pb'],['Aim °','aim'],['Spin','spin']].map(([k,key])=>{
          const number=key==='aim'?r.aim?.aimDegrees:r[key];
          const base=key==='aim'?baseline.aim?.aimDegrees:baseline[key];
          return k+' '+(number==null?'—':Number(number.toFixed(3)))+(Number.isFinite(base)&&Number.isFinite(number)?' (Δ '+Number((number-base).toFixed(3))+')':'');
        }),r.source].join(' · ');
      row.append(title,detail);children.push(row);
    }
  }
  if(current===revision)grid.replaceChildren(...children);
}

function showCandidates(candidates) {
  const container = byId('adaptive-candidates');
  container.hidden = !candidates.length;
  container.replaceChildren();
  if (!candidates.length) return;
  const heading = document.createElement('h2');
  heading.textContent = 'Experimental · กรณีอ้างอิงแยกตาม Spin';
  const note = document.createElement('p');
  note.textContent = 'ใช้ Caliper และ PB ของแต่ละตารางแยกกัน ค่า % เทียบจาก Caliper ÷ ระยะไม้จริง ไม่มีการเลือก Spin ให้';
  container.append(heading, note);
  for (const row of candidates) {
    const article = document.createElement('article');
    article.textContent = `${row.source} · Spin ${row.spin} · Power เทียบเกจ ${row.percent.toFixed(2)}% · Caliper ${row.caliper.toFixed(2)}y · PB ${row.pb.toFixed(3)} · Aim ${row.aim.aimDegrees.toFixed(2)}° · ${row.aim.lateralYards.toFixed(2)}y` +
      (row.percent > 100 ? ' · เกินสเกลระยะไม้' : '');
    container.append(article);
  }
}

function syncDial(wind, manual) {
  const text = wind ? String(wind.dial) : '';
  slider.value = text || '0';
  byId('dial-face').toggleAttribute('data-empty', !wind);
  byId('dial-face').style.setProperty('--dial', slider.value + 'deg');
  byId('dial-reading').textContent = wind
    ? `หน้าปัด ${text}° · Excel ${wind.angle}° ${wind.windSide}`
    : 'ยังไม่ได้เลือกมุมลม';
  for (const input of [form.elements.manual,form.elements.fallbackAngle]) {
    input.placeholder = !manual && wind ? text + '° จากภาพ' : '';
    if (input !== document.activeElement) input.value = manual ? text : '';
  }
}

function chooseAngle(value) {
  manualSelection = manualWind(value);
  invalidate();
}
slider.addEventListener('input', () => chooseAngle(slider.valueAsNumber));
for (const [id, delta] of [['dial-minus', -1], ['dial-plus', 1]]) {
  byId(id).addEventListener('click', () => {
    const angle = calculationInput().wind?.dial ?? 0;
    chooseAngle((angle + delta + 360) % 360);
  });
}
byId('apply-dial').addEventListener('click', () => chooseAngle(slider.valueAsNumber));
byId('compare-woods').addEventListener('click', () => {
  if (byId('wood-comparison').hidden) return;
  const token = ++revision;
  void renderComparison(byId('wood-results'), calculationInput(), () => token === revision);
});

function showReview(result) {
  const panel = byId('angle-review');
  panel.hidden = !result?.review?.length;
  panel.replaceChildren();
  if (panel.hidden) return;
  panel.append('แกนที่พบยังไม่ยืนยันหัวลูกศร · เทียบภาพแล้วเลือกมุมเอง');
  for (const angle of result.review) {
    const button = document.createElement('button');
    button.type = 'button';
    const dial = manualWind(handedness.value === 'mirrored' ? (360-angle)%360 : angle).dial;
    button.textContent = 'เลือก '+dial+'°';
    button.onclick = () => chooseAngle(dial);
    panel.append(button);
  }
}
const specialLibrary = initSpecialShots(byId('special-library'),{
  currentInputs: () => {
    const {values,wind} = calculationInput();
    const {aimSide,spin,...input} = specialInputs(values,wind);
    return values.mode === 'power' && [values.normal,values.powerBonus,values.card].every(Number.isFinite)
      ? {...input,totalPower:values.normal+values.powerBonus+values.card} : input;
  },
  currentImage: () => gameImage,
  courseOptions:byId('special-course-options'),
  changed: invalidate,
});
syncDial(null,false);
for (let speed = 0; speed <= 9; speed++) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = speed;
  button.addEventListener('click', () => {
    form.elements.wind.value = speed;
    for (const event of ['input', 'change']) form.elements.wind.dispatchEvent(new Event(event, { bubbles: true }));
  });
  byId('wind-quick').append(button);
}
