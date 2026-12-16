import {observedC} from './adaptive-wind.mjs';
import {checkReplay, landingMeasurement, replayImage} from './replay-evidence.mjs';
import { createRealAnalyzer } from '../real-regression.mjs';
import { calibrationContext } from './adaptive-calibration.mjs';
import { aimStep, compareWindImages, lateralFromAim } from './aim-precision.mjs';
import { calculateAdaptiveShot } from './adaptive-shot.mjs';
import { manualWind, screenshotWind } from './integration.mjs';
import { compareFieldPredictions, compareReportedShot, proposeFieldCalibration, sample006, sample007, sample008, sample009 } from './field-validation.mjs';
import { calibrationProposal, createShotLearning, exportShots, importShotReport } from './shot-learning.mjs';
import { normalProfile } from './shot-diagnostics.mjs';
import { initShotHistory } from './shot-history-ui.mjs';

const byId = id => document.getElementById(id);
const outcomeLabel = { holed: 'ลงหลุม', missed: 'ไม่ลงหลุม', left: 'พลาดซ้าย', right: 'พลาดขวา',
  short: 'สั้น', long: 'ยาว', unknown: 'ไม่ทราบสาเหตุ' };
const optionalNumber = input => Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : null;
const sideLabel = { left: 'ซ้าย', right: 'ขวา' };
const aimText = (aim, side, lateral) => aim == null ? '—'
  : `${aim.toFixed(2)}°${side ? ' ' + sideLabel[side] : ''}${lateral == null ? '' : ` / ${lateral.toFixed(2)}y`}`;
const rangeText = range => range ? `${range.min.toFixed(2)}–${range.max.toFixed(2)}° ${sideLabel[range.side]}` : '';
const metricNames = { caliper: 'Caliper (y)', spin: 'Spin', aim: 'ขนาดมุมเล็ง (°)' };

export function initShotLearning(applyProfile, loadWorkbook, onHistoryChange) {
  const store = createShotLearning(() => window.localStorage);
  const profileForm = byId('club-upgrade');
  const form = byId('shot-record');
  const open = byId('open-shot-record');
  const quick = byId('quick-shot');
  const savedRange = byId('saved-club-range');
  const status = byId('learning-status');
  const renderDashboard = initShotHistory(byId, store.shots);
  let snapshot;
  let countsEdited = false;
  setupFieldValidation();
  setupSample007(loadWorkbook);
  setupSample008();
  setupSample009();

  const profileSelection = () => [profileForm.elements.club.value, profileForm.elements.normal.valueAsNumber];
  function formatProposal(proposal) {
    return Object.entries(proposal).map(([key, value]) =>
      `${metricNames[key]} ${value.offset === null ? '—' : (value.offset > 0 ? '+' : '') + value.offset.toFixed(3)} · n=${value.count}`).join('\n');
  }

  function showProfile(loadCurrent) {
    const club = profileForm.elements.club.value;
    const profile = store.profile(club);
    byId('confirm-291').hidden = club !== '1W' || profile.current !== 289;
    if (loadCurrent) profileForm.elements.normal.value = profile.current;
    const [, range] = profileSelection();
    const support = normalProfile({ club, normal: range, mode: 'normal' });
    const equipment = store.equipment(club, range);
    for (const field of ['powerBonus', 'cardBonus', 'maxSpin']) profileForm.elements[field].value = equipment[field] ?? '';
    byId('profile-summary').textContent = `ปัจจุบัน ${profile.current}y · ก่อนหน้า ${profile.previous ?? '—'} · ` +
      `ประวัติ ${profile.upgrades.map(entry => `${entry.from}→${entry.to}y`).join(', ') || '—'} · ` +
      (support ? `${support.type} · ${support.source}` : 'Unsupported · ไม่มีสูตรสำหรับไม้และระยะนี้');
    savedRange.replaceChildren(...Object.keys(profile.ranges).map(value => new Option(value + 'y', value)));
    savedRange.value = String(profile.current);
    if (savedRange.selectedIndex === -1 && savedRange.options.length) savedRange.selectedIndex = 0;
    byId('activate-club-range').disabled = !savedRange.options.length;
    renderHistory();
  }

  function renderHistory() {
    renderDashboard();
    const [club, range] = profileSelection();
    const shots = store.shots();
    const proposal = calibrationProposal(shots, club, range);
    byId('calibration-proposal').textContent = `ข้อเสนอจากช็อตลงหลุมที่มีค่าจริง (ค่าจริง − คำนวณ)\n${formatProposal(proposal)}\nใช้เปรียบเทียบเท่านั้น กลุ่มตัวอย่างอาจซ้ำเงื่อนไขเดิม`;
    const { active, calibration } = store.equipment(club, range);
    byId('calibration-version').textContent = active === null ? 'ยังไม่มีเวอร์ชันอ้างอิง' :
      `เวอร์ชันอ้างอิง ${active + 1}/${calibration.length}\n${formatProposal(calibration[active].proposal)}`;
    byId('rollback-calibration').disabled = active === null;
    byId('save-calibration').disabled = !Object.values(proposal).some(item => item.count);
    byId('recent-shots').replaceChildren(...shots.filter(row => row.input.club === club && row.input.normal === range)
      .slice().reverse().slice(0, 10).map(row => {
        const item = document.createElement('li');
        const predictedYards = row.predicted?.lateral ?? lateralFromAim(row.input.distance, row.predicted?.aim);
        const estimatedActual = lateralFromAim(row.input.distance, row.actual.aim);
        const actualYards = row.actual.lateral ?? estimatedActual;
        const calculated = aimText(row.predicted?.aim, row.predicted?.side, predictedYards);
        const actual = aimText(row.actual.aim, row.actual.side, actualYards) +
          (row.actual.lateral == null && estimatedActual !== null ? ' (ระยะข้างจากมุม)' : '');
        item.textContent = `${outcomeLabel[row.outcome]} · ${row.input.distance}y · ${row.wind.dial}° · Caliper ${row.actual.caliper ?? '—'} · Spin ${row.actual.spin ?? '—'} · Aim คำนวณ ${calculated} · Aim จริง ${actual}${row.actual.aimRange ? ' · ช่วงลง ' + rangeText(row.actual.aimRange) : ''}`;
        return item;
      }));
  }

  profileForm.elements.club.addEventListener('change', () => showProfile(true));
  profileForm.elements.normal.addEventListener('change', () => showProfile(false));
  profileForm.addEventListener('submit', event => {
    event.preventDefault();
    try {
      const [club, range] = profileSelection();
      store.setProfile(club, range, Object.fromEntries(['powerBonus', 'cardBonus', 'maxSpin']
        .map(field => [field, optionalNumber(profileForm.elements[field])])));
      showProfile(true);
      applyProfile(club, range);
      status.textContent = 'บันทึกโปรไฟล์แล้ว';
    } catch (error) { status.textContent = error.message; }
  });
  byId('activate-club-range').addEventListener('click', () => {
    try {
      const club = profileForm.elements.club.value;
      const range = Number(savedRange.value);
      store.activateProfile(club, range);
      showProfile(true);
      applyProfile(club, range);
      status.textContent = 'ใช้โปรไฟล์ที่บันทึกแล้ว';
    } catch (error) { status.textContent = error.message; }
  });
  for (const [id, action] of [['save-calibration', 'saveCalibration'], ['rollback-calibration', 'rollback']]) {
    byId(id).addEventListener('click', () => {
      try {
        store[action](...profileSelection());
        renderHistory();
        status.textContent = 'อัปเดตเวอร์ชันอ้างอิงแล้ว';
      } catch (error) { status.textContent = error.message; }
    });
  }

  for (const type of ['json', 'csv']) {
    byId('export-' + type).addEventListener('click', () => {
      const data = exportShots(store.shots(), type);
      const url = URL.createObjectURL(new Blob([data], { type: type === 'json' ? 'application/json' : 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'pangyaxlab-shots.' + type;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }
  byId('import-shots').addEventListener('change', async event => {
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = '';
    const importStatus = byId('wind-history-import-status');
    try {
      const count = store.shots().length;
      const {rows,rejected} = importShotReport(await file.text(), /\.csv$/i.test(file.name) ? 'csv' : 'json');
      if (rows.length) store.import(rows);
      const added = store.shots().length-count;
      status.textContent = `นำเข้า ${added} รายการใหม่ · รหัสซ้ำ ${rows.length-added} · อ่านไม่ได้ ${rejected.length}`;
      importStatus.textContent = [status.textContent,...rejected.map(entry=>`แถว ${entry.index} · ${entry.reason}`)].join('\n');
      byId('shot-import-rejected').replaceChildren(...rejected.map(entry=>{
        const item=document.createElement('li');
        item.textContent=`แถว ${entry.index} ${entry.id ?? ''} · ${entry.reason}`;
        return item;
      }));
      onHistoryChange?.();
      renderHistory();
    } catch (error) {
      status.textContent = error.message;
      importStatus.textContent = error.message;
      byId('shot-import-rejected').replaceChildren();
    }
  });

  byId('adaptive-export').addEventListener('click',()=>byId('export-json').click());
  byId('adaptive-import').addEventListener('click',()=>byId('import-shots').click());
  byId('wind-history-import').addEventListener('click',()=>byId('import-shots').click());

  function selectedPrediction() {
    if (!snapshot) return null;
    const { result, candidates } = snapshot;
    return result.error ? candidates.find(item => String(item.range) === form.elements.candidate.value) ?? null : result;
  }

  form.elements.actualWindDial.addEventListener('input',renderAim);

  function renderAim() {
    const aim = optionalNumber(form.elements.aim);
    const selected = selectedPrediction();
    const c = snapshot?.cEngine;
    const prediction = c ? {aimDegrees:c.adaptiveAim ?? c.aim,side:c.side,lateralYards:c.adaptiveAim==null ? c.lateral : lateralFromAim(snapshot.input.distance,c.adaptiveAim)} : selected?.aim;
    const displayedAim = snapshot?.adaptiveAim ?? prediction?.aimDegrees;
    const base = aim ?? displayedAim;
    byId('aim-minus').disabled = base == null || base === 0;
    byId('aim-plus').disabled = base == null || base === 180;
    byId('confirm-calculated-shot').disabled = !selected && !c;
    byId('record-calculated').textContent = c ? 'C Engine · Experimental' : selected
      ? `คำนวณ · Caliper ${selected.caliper.toFixed(2)}y · Spin ${selected.spin ?? '—'} · ${selected.source}`
      : 'เลือกตารางอ้างอิงที่ใช้ยิง';
    const dial = optionalNumber(form.elements.actualWindDial);
    const measuredWind = dial===null ? null : manualWind(dial);
    const inverse = snapshot && measuredWind && form.elements.outcome.value==='holed'
      ? observedC(snapshot.input.distance,snapshot.input.wind,measuredWind.angle,aim) : null;
    byId('observed-c').textContent = inverse==null
      ? 'C ย้อนกลับรอ Aim ที่ยิงลงและมุมลมจริงที่วัดได้'
      : `C ย้อนกลับ ${inverse.toFixed(4)} · มุม ${measuredWind.angle}° ${measuredWind.windSide}`;
    const measured = optionalNumber(form.elements.lateral);
    const lateral = measured ?? lateralFromAim(snapshot?.input.distance, aim);
    byId('aim-comparison').textContent = `Aim คำนวณ ${aimText(displayedAim, prediction?.side, snapshot?.adaptiveAim==null ? prediction?.lateralYards : lateralFromAim(snapshot.input.distance,displayedAim))} · ` +
      `Aim จริง ${aimText(aim, form.elements.side.value, lateral)}` +
      (lateral !== null && measured === null ? ' (ระยะข้างจากมุม)' : '');
  }

  for (const [id, direction] of [['aim-minus', -1], ['aim-plus', 1]]) {
    byId(id).addEventListener('click', () => {
      const next = aimStep(optionalNumber(form.elements.aim) ?? snapshot?.cEngine?.adaptiveAim ?? snapshot?.cEngine?.aim ?? selectedPrediction()?.aim?.aimDegrees, direction);
      if (next === null) return;
      form.elements.aim.value = next;
      renderAim();
    });
  }
  for (const button of form.querySelectorAll('[data-step-field]')) {
    button.addEventListener('click', () => {
      const { stepField, step } = button.dataset;
      const input = form.elements[stepField];
      const base = optionalNumber(input) ?? selectedPrediction()?.[stepField] ?? (input.step === '1' ? 0 : null);
      if (base === null) return;
      input.value = Math.max(Number(input.min), Math.min(Number(input.max), Number((base + Number(step)).toFixed(10))));
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }
  function setOutcomeCounts(outcome) {
    const atLeastOne = outcome && outcome !== 'unknown';
    form.elements.success.value = atLeastOne ? Number(outcome === 'holed') : '';
    form.elements.failure.value = atLeastOne ? Number(outcome !== 'holed') : '';
  }
  form.addEventListener('input', event => {
    if (['success', 'failure'].includes(event.target.name)) countsEdited = true;
    if (event.target.name === 'outcome' && !countsEdited) setOutcomeCounts(event.target.value);
    renderAim();
  });
  byId('confirm-calculated-shot').addEventListener('click', () => {
    const prediction = selectedPrediction();
    const c = snapshot?.cEngine;
    if (!prediction && !c) return;
    const options = form.elements;
    options.caliper.value = prediction?.caliper ?? '';
    if (prediction?.kind === 'special') options.power.value = prediction.percent;
    fillSpinFromSnapshot();
    options.aim.value = snapshot.adaptiveAim ?? c?.aim ?? prediction?.aim?.aimDegrees ?? '';
    options.side.value = c?.side ?? prediction?.aim?.side ?? '';
    byId('record-status').textContent = 'กรอกค่าตามโปรแกรมแล้ว · ตรวจทิศและกดยืนยันบันทึก';
    renderAim();
  });

  const measure = field => landingMeasurement({
    grids:optionalNumber(form.elements[field==='missDepth' ? 'depthGrids' : 'sideGrids']),
    yards:optionalNumber(form.elements[field]),
    scale:form.elements.gridScale.valueAsNumber,
  });
  let replayUrl;
  function showReplay() {
    if (replayUrl) URL.revokeObjectURL(replayUrl);
    replayUrl = undefined;
    const img = byId('record-replay-preview');
    const file = form.elements.replay.files[0];
    img.hidden = true;
    img.removeAttribute('src');
    if (!file) return;
    try {
      checkReplay(file);
      replayUrl = URL.createObjectURL(file);
      img.src = replayUrl;
      img.hidden = false;
      byId('record-status').textContent = '';
    } catch(error) {
      form.elements.replay.value = '';
      byId('record-status').textContent = error.message;
    }
  }
  function showLanding() {
    const target = byId('landing-yards');
    const label = yards => yards===null ? 'ไม่ทราบ' : yards.toFixed(2)+'y';
    try {
      target.textContent = `สั้น/ยาว ${label(measure('missDepth'))} · ซ้าย/ขวา ${label(measure('missSide'))}`;
    } catch (error) { target.textContent = error.message; }
  }
  form.elements.replay.addEventListener('change',showReplay);
  form.addEventListener('input',showLanding);
  function fillSpinFromSnapshot() {
    const spin = snapshot.input.spin ?? selectedPrediction()?.spin ?? snapshot.cEngine?.spin;
    form.elements.spin.value = Number.isInteger(spin) && spin>=0 && spin<=30 ? spin : '';
  }
  form.elements.candidate.addEventListener('change',()=>{
    if (snapshot && !form.elements.spin.value) fillSpinFromSnapshot();
    renderAim();
  });
  function openRecord(outcome = '') {
    if (!snapshot) return;
    const { input, wind } = snapshot;
    form.reset();
    countsEdited = false;
    try {
      const scale = Number(localStorage.getItem('pangyaxlab.greenGridYards'));
      if (scale>=.01 && scale<=999) form.elements.gridScale.value = scale;
    } catch {}
    byId('landing-evidence').open = false;
    showReplay();
    showLanding();
    byId('record-advanced').open = false;
    form.elements.actualClub.value = input.club;
    form.elements.actualNormal.value = input.normal;
    const side = snapshot.cEngine?.side ?? selectedPrediction()?.aim?.side ?? input.aimSide;
    form.elements.side.value = side==='left' || side==='right' ? side : '';
    fillSpinFromSnapshot();
    if (wind.source==='manual') form.elements.actualWindDial.value = wind.dial;
    form.elements.outcome.value = outcome;
    setOutcomeCounts(outcome);
    byId('shot-record-context').textContent =
      `${input.club} Normal ${input.normal}y · ระยะหลุม ${input.distance}y · ${input.elevation}m · ลม ${input.wind}m · Excel ${wind.angle}° ${wind.windSide}`;
    form.hidden = false;
    renderAim();
    byId('record-status').textContent = '';
    form.scrollIntoView({ block: 'nearest' });
  }
  open.addEventListener('click', () => openRecord());
  quick.addEventListener('click', event => {
    const outcome = event.target.closest('button')?.dataset.outcome;
    if (outcome) openRecord(outcome);
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = form.querySelector('button[type=submit]');
    if (!snapshot || button.disabled) return;
    const { input, wind } = snapshot;
    const options = form.elements;
    const prediction = selectedPrediction();
    if (!prediction && !snapshot.cEngine) {
      byId('record-status').textContent = 'เลือกตารางอ้างอิงที่ใช้ยิงก่อนบันทึก';
      return;
    }
    const predicted = prediction ? { source: prediction.source, percent: prediction.percent, caliper: prediction.caliper,
      pb: prediction.pb, spin: prediction.spin ?? null, aim: prediction.aim?.aimDegrees ?? null, side: prediction.aim?.side ?? null,
      lateral: prediction.aim?.lateralYards ?? null, anchorRange: prediction.range ?? null,
      ...(prediction.kind === 'special' ? {kind:'special'} : {}) } : null;
    const actual = Object.fromEntries(['caliper', 'spin', 'aim', 'power', 'lateral'].map(field => [field, optionalNumber(options[field])]));
    actual.side = options.side.value || null;
    actual.windDial = optionalNumber(options.actualWindDial) ??
      (options.trainingConfirmed.checked ? wind.dial : null);
    actual.club = options.actualClub.value || null;
    actual.normal = optionalNumber(options.actualNormal);
    const min = optionalNumber(options.aimMin), max = optionalNumber(options.aimMax);
    const side = options.rangeSide.value;
    if ((min !== null || max !== null || side) && (min === null || max === null || min > max || !side)) {
      byId('record-status').textContent = 'ระบุช่วงต่ำสุด สูงสุด และทิศให้ครบ';
      return;
    }
    actual.aimRange = min === null ? null : { min, max, side };
    try {
      const id = crypto.randomUUID();
      const depth = measure('missDepth'), side = measure('missSide');
      const replay = options.replay.files[0];
      const scale = options.gridScale.valueAsNumber;
      if (!Number.isFinite(scale) || scale<.01 || scale>999) throw Error('ตรวจหลาต่อช่องกรีน');
      const row = { id, cEngine:snapshot.cEngine, at: new Date().toISOString(), input, wind, predicted, actual,
        outcome: options.outcome.value, equipment: input.club==='6I' ? null : store.equipment(input.club, input.normal),
        training: [input.powerBonus,input.card].every(n=>Number.isInteger(n) && n>=0 && n<=100) ? {context:prediction && prediction.kind !== 'special' && !snapshot.cEngine ? calibrationContext(input,wind,prediction) : null,confirmed:options.trainingConfirmed.checked,
          settings:{powerBonus:input.powerBonus,card:input.card},depth,side} : null,
        recording: { build: byId('build-id').title || null, inputSources: snapshot.inputSources,
          success: optionalNumber(options.success), failure: optionalNumber(options.failure) },
        landing:{scale,depthGrids:optionalNumber(options.depthGrids),sideGrids:optionalNumber(options.sideGrids),replay:!!replay} };
      button.disabled = true;
      if (replay) {
        checkReplay(replay);
        await replayImage(id,replay);
      }
      store.import([row]);
      try { localStorage.setItem('pangyaxlab.greenGridYards',String(scale)); } catch {}
      form.reset();
      form.hidden = true;
      showReplay();
      byId('record-status').textContent = 'บันทึกผลยิงแล้ว';
      byId('shot-learning').open = true;
      if (input.club!=='6I') {
        profileForm.elements.club.value = input.club;
        profileForm.elements.normal.value = input.normal;
        showProfile(false);
      } else renderHistory();
      onHistoryChange?.();
    } catch (error) { byId('record-status').textContent = error.message; }
    finally { button.disabled = false; }
  });
  showProfile(true);
  byId('confirm-291').addEventListener('click', () => api.confirmUpgrade('1W', 291));

  const api = {
    shots: store.shots,
    current: club => store.profile(club).current,
    confirmedCurrent(club) {
      const profile = store.profile(club);
      return Object.hasOwn(profile.ranges, profile.current) ? profile.current : null;
    },
    confirmUpgrade(club, range) {
      try {
        const { powerBonus, cardBonus, maxSpin } = store.equipment(club, range);
        store.setProfile(club, range, { powerBonus, cardBonus, maxSpin });
        profileForm.elements.club.value = club;
        showProfile(true);
        applyProfile(club, range);
      } catch (error) { status.textContent = error.message; byId('shot-learning').open = true; }
    },
    useShot(value) {
      snapshot = value;
      form.hidden = true;
      form.reset();
      quick.hidden = open.hidden = !value || (value.result.error && !value.candidates.length && !value.cEngine);
      if (!value) return;
      optionsForCandidates(value.candidates);
    },
  };

  return api;

  function optionsForCandidates(candidates) {
    const select = form.elements.candidate;
    select.replaceChildren(new Option('งดเลือกผลอ้างอิง', ''), ...candidates.map(row => new Option(row.source, row.range)));
    byId('record-candidate').hidden = !candidates.length;
  }
}

function setupFieldValidation() {
  const { aggregate, reference } = sample006;
  const { calculated, actual } = reference;
  byId('sample-006-aggregate').textContent =
    `ผลรวม ${aggregate.club} Normal ${aggregate.normal}y · ลง ${aggregate.made}/${aggregate.attempts} หลุม · ปรับ Aim เอง`;
  const range = actual.aimRange;
  const minY = lateralFromAim(reference.distance, range.min);
  const maxY = lateralFromAim(reference.distance, range.max);
  byId('sample-006-reference').textContent = `ช็อตอ้างอิง ${reference.course} หลุม ${reference.hole} · ${reference.distance}y · ${reference.elevation}m · ลม ${reference.wind}m · ภาพ ${reference.imageAngle}° / Excel ${reference.angle}° ${reference.windSide} · ` +
    `คำนวณ Caliper ${calculated.caliper}y / PB ${calculated.pb} / Spin ${calculated.spin} / Aim ${calculated.aim}° · ` +
    `ค่าจริง Caliper ${actual.caliper}y / Spin ${actual.spin} / ช่วงลง ${rangeText(range)} (${minY.toFixed(2)}–${maxY.toFixed(2)}y จากมุม) · ${reference.observation}`;

  const inputs = ['wind-before', 'wind-after'].map(byId);
  const images = [null, null];
  const revision = [0, 0];
  const pending = [false, false];
  const output = byId('wind-pair-result');
  inputs.forEach((input, index) => input.addEventListener('change', async () => {
    const token = ++revision[index];
    images[index] = null;
    const file = input.files[0];
    pending[index] = Boolean(file);
    output.textContent = file ? 'กำลังอ่านภาพ' : '';
    if (file) {
      const result = await createRealAnalyzer()(file);
      if (token !== revision[index]) return;
      images[index] = result;
      pending[index] = false;
    }
    const delta = compareWindImages(...images);
    output.textContent = pending.some(Boolean) ? 'กำลังอ่านภาพ' :
      delta === null ? 'ต้องมีภาพก่อนและหลังที่อ่านลูกศรได้ทั้งคู่' :
      `มุมภาพ ${images[0].currentAngle.toFixed(1)}° → ${images[1].currentAngle.toFixed(1)}° · ต่าง ${delta.toFixed(1)}° · แกนและสาเหตุยังไม่ยืนยัน`;
  }));
}

function setupSample007(loadWorkbook) {
  const { aggregate, reference } = sample007;
  const { actual } = reference;
  byId('sample-007-aggregate').textContent =
    `ผู้เล่นรายงานลง ${aggregate.made}/${aggregate.attempts} หลุม · ${aggregate.club} Normal ${aggregate.normal}y`;
  byId('sample-007-actual').textContent =
    `${reference.course} หลุม ${reference.hole} · ${reference.distance}y · ${reference.elevation}m · ลม ${reference.wind}m · ภาพ ${reference.imageAngle}° / Excel ${reference.angle}° ${reference.windSide} · ค่าจริง Caliper ${actual.caliper}y · Spin ${actual.spin} · ช่วงลง ${rangeText(actual.aimRange)}`;

  const panel = byId('field-validation-007');
  const status = byId('sample-007-proposal');
  let loaded = false;
  panel.addEventListener('toggle', async () => {
    if (!panel.open || loaded) return;
    loaded = true;
    status.textContent = 'กำลังโหลดผลคำนวณ';
    const wind = screenshotWind({ status: 'Returned Angle', currentAngle: reference.imageAngle }, 'aligned');
    const { candidates } = await calculateAdaptiveShot(loadWorkbook, { ...reference, shot: 'dunk', mode: 'normal' }, wind);
    if (!candidates.length) {
      loaded = false;
      status.textContent = 'โหลดผลอ้างอิงไม่ได้ ลองปิดแล้วเปิดอีกครั้ง';
      return;
    }
    const rows = compareFieldPredictions(actual, candidates);
    byId('sample-007-predictions').replaceChildren(...rows.map(row => {
      const item = document.createElement('li');
      item.textContent = `${row.source} · Spin ${row.spin} (${row.spinMatch ? 'ตรง' : 'ต่าง'}) · Caliper ${row.caliper.toFixed(2)}y · คลาดเคลื่อน ${row.caliperError.toFixed(2)}y · Aim ${row.aim.aimDegrees.toFixed(2)}° · ห่างจากช่วงลง ${row.aimError.toFixed(4)}°`;
      return item;
    }));
    const proposal = proposeFieldCalibration(rows);
    status.textContent = proposal
      ? `ข้อเสนอทดลองเฉพาะเงื่อนไข #007 · เทียบ ${proposal.source} (Spin ${proposal.spin}) · ส่วนต่าง Caliper (จริง − คำนวณ) ${proposal.caliperOffset.toFixed(2)}y · ขนาด Aim อยู่ในช่วงลง แกนและทิศคำนวณยังไม่ยืนยัน · มีรายละเอียด ${proposal.conditions} เงื่อนไข · สูตรไม่เปลี่ยน`
      : 'ข้อมูลยังไม่พอสำหรับข้อเสนอทดลอง';
  });
}

function setupReportedFieldSample(id, { aggregate, baseline, reference }, powerLabel) {
  const prefix = 'sample-' + id + '-';
  const { actual, reportedPrediction: predicted } = reference;
  const errors = compareReportedShot(actual, predicted);
  byId(prefix + 'aggregate').textContent =
    `ผู้เล่นรายงานลง ${aggregate.made}/${aggregate.attempts} · ${aggregate.club} Normal ${aggregate.normal}y`;
  byId(prefix + 'conditions').textContent =
    `${reference.course} หลุม ${reference.hole} · Dunk · ${reference.distance}y · ${reference.elevation}m · ลม ${reference.wind}m · ภาพ ${reference.imageAngle}° / Excel ${reference.angle}° ${reference.windSide}`;
  const pb4 = predicted.pb4 == null ? '' : ` · PB/4 ${predicted.pb4.toFixed(2)}`;
  byId(prefix + 'prediction').textContent =
    `ผลอ้างอิงจาก Build ${baseline} · ${predicted.source} · PB ${predicted.pb.toFixed(3)}${pb4} · ส่วนต่าง = ค่าจริง − ค่าคำนวณ`;

  const metrics = [
    ['caliper', 'Caliper', 'y', 2, 2],
    ['power', powerLabel, '%', 4, 2, ' จุดเปอร์เซ็นต์'],
    ['spin', 'Spin', '', 0, 0],
    ['aim', 'ขนาดมุมเล็ง', '°', 2, 2],
    ['lateral', 'ระยะด้านข้าง', 'y', 2, 2],
  ];
  byId(prefix + 'errors').replaceChildren(...metrics.map(([key, label, unit, actualPrecision, precision, errorUnit = unit]) => {
    const row = document.createElement('li');
    const measured = actual[key] == null ? '—' : `${actual[key].toFixed(actualPrecision)}${unit}`;
    const difference = errors[key] == null ? '—' : `${errors[key].toFixed(precision)}${errorUnit}`;
    row.textContent = `${label} · จริง ${measured} · คำนวณ ${predicted[key].toFixed(precision)}${unit} · ส่วนต่าง ${difference}`;
    return row;
  }));
}

function setupSample008() {
  setupReportedFieldSample('008', sample008, 'Power เทียบเกจ');
  const { actual, reportedMiss } = sample008.reference;
  byId('sample-008-observation').textContent =
    `ผู้เล่นรายงานว่าเล็ง ${aimText(actual.aim, actual.side)} แล้วลง และรายงานว่า ${reportedMiss.aim.toFixed(2)}° ไม่ลง · ข้อมูลสำหรับ Adaptive Calibration หนึ่งเงื่อนไข ยังไม่ใช้เป็นค่าชดเชยอัตโนมัติ`;
}

function setupSample009() {
  setupReportedFieldSample('009', sample009, 'Power ตามโปรแกรม');
  const { actual } = sample009.reference;
  byId('sample-009-observation').textContent =
    `ผู้เล่นรายงานว่าเล็ง ${aimText(actual.aim, actual.side)} แล้วลง · Spin ${actual.assumedSpin} อ้างอิงจากโปรแกรม ค่า Spin ที่ใช้ยิงจริงยังรอยืนยัน`;
  for (const [id, { reference }] of [['008', sample008], ['009', sample009]]) {
    const delta = compareReportedShot(reference.actual, reference.reportedPrediction);
    const row = document.createElement('li');
    row.textContent = `#${id} · ${reference.course} · ลม ${reference.wind}m · ${reference.angle}° ${reference.windSide} · Caliper ${delta.caliper.toFixed(2)}y · ขนาด Aim ${delta.aim.toFixed(2)}° · ระยะด้านข้าง ${delta.lateral.toFixed(2)}y`;
    byId('sample-009-comparison').append(row);
  }
}
