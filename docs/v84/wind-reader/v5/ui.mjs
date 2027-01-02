import {localStorage} from '../../scoped-storage.mjs';
import {supportsNativeShot,ironProfileRange,DEFAULT_PLAYER} from '../../research/v8/native-flight.mjs?v=8.4';
import {createPrivateReferenceUI} from './private-reference.mjs';
import {caliperConsistency} from './precision-engine.mjs';
import {preferExcel,resolveHybrid} from './hybrid-selection.mjs';
import {aimPbPresentation} from './units.mjs?v=5.5';
import {createAimCalibrationUI} from './real-shot-ui.mjs?v=6.1.6';
import {createRealAnalyzer} from '../real-regression.mjs?v=6.1.8';
import {initWindCrop} from '../v4/manual-wind-crop.mjs';
import {screenshotWind} from '../v4/integration.mjs';
import {candidates, excelWind, selectShot, resolveSpinGroup, supportedPowerShots, actualSpinLimit} from './shot-selection.mjs?v=6.0.7-recovery';
import {clubs, fields as profileFields, loadClubSet, saveClubSet, withRelatedWoods, evaluateClubShot, effectiveDistance, recommendClubs} from './club-engine.mjs?v=6.0.7-recovery';
import {inspectShotHud,warmHudOcr} from '../v4/hud-capture.mjs?v=ocr1810';
import {createSmartHistory} from './smart-history.mjs';
import {createInputHistory} from '../v4/input-history.mjs';
import {captureFrame,readMainPower,conflictingWoodRange} from './capture-frame.mjs?v=ocr1810';
const readWind = createRealAnalyzer({adaptive:true,gameHud:true,recoverRingArrow:true,loadImage:captureFrame});
const $=id=>document.getElementById(id),history=createInputHistory(()=>localStorage);
const smart=createSmartHistory(localStorage);
void fetch(new URL('./build-info.json', import.meta.url), {cache:'no-store'})
  .then(response => response.ok ? response.json() : null)
  .then(build => {
    $('build-id').textContent = /^[a-f0-9]{40}$/.test(build?.commit ?? '')
      ? 'Build · ' + build.commit.slice(0,12)+(build.version!==document.documentElement?.dataset?.version?' · ฐาน V'+build.version+' / รุ่นพัฒนายังไม่เผยแพร่':'') : 'Build · ไม่พบรหัส';
    if (/^[a-f0-9]{40}$/.test(build?.commit ?? '')) $('build-id').title = build.commit;
  })
  .catch(() => { $('build-id').textContent = 'Build · ไม่พบรหัส'; });
const models = (await Promise.all(
  ['./models.json', './extra-models.json', './1w-toma-s7.json'].map(async path => {
    const response = await fetch(path);
    if (!response.ok) throw Error('โหลดชุดสูตรไม่สำเร็จ');
    return response.json();
  })
)).flat();
$('inputs').addEventListener('submit', event => event.preventDefault());
const keys = ['distance','height','wind','angle','slope','lie','clubDistance'];
const number = id => {
  const value = $(id).value.trim();
  if (!value || (['height','slope'].includes(id) && !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value))) return NaN;
  return Number(value);
};
const option = value => Object.assign(document.createElement('option'), {value});
const selected = () => ({club:$('club').value, shot:$('shot').value, ps:number('ps'),
  spin:$('spin').value === '' ? null : number('spin'), distance:number('clubDistance')});
let lastFormulaContext;
let formulaNotice = '';
let calibrationUI;
let simulationInput;
let simulationSeed;
let simulationBaseline;
const privateReferences=createPrivateReferenceUI($,localStorage,render);
let physicsWorker;
let physicsTimer;
let comparisonTimer;

function shotCard(result, spin, simulated) {
  const card = document.createElement('article');
  card.className = 'shot-card';
  const heading = document.createElement('h3');
  heading.textContent = 'Spin ' + (spin ?? '—');
  card.append(heading);
  const line = (text, className = '') => {
    const paragraph = document.createElement('p');
    paragraph.className = className;
    paragraph.textContent = text;
    card.append(paragraph);
  };
  const status = {Experimental:'Experimental · Physics', Estimated:'Estimated · Excel',
    Recovered:'Recovered · Excel', Unverified:'Exact · Excel'}[result.status];
  if (!status) {
    line('Unsupported');
    line(result.reason ?? 'ยังไม่มีคำตอบ Spin จำนวนเต็ม', 'shot-basis');
    return card;
  }
  const format = (value, digits, unit) => Number.isFinite(value) ? value.toFixed(digits) + unit : '—';
  line(status, 'shot-basis');
  line('Caliper ' + format(result.caliper, 1, 'y'),'quick-caliper');
  line('Power ' + format(result.percent, 2, '%'));
  if (simulated) {
    const angle = result.aimDegrees;
    const direction = angle < 0 ? '← ซ้าย' : angle > 0 ? 'ขวา →' : 'ตรง';
    line('Wind Aim');
    line(Number.isFinite(angle) ? format(Math.abs(angle), 4, '°') + ' ' + direction : '—', 'quick-wind');
    line('Aim Yards ' + format(Math.abs(result.aimYards ?? NaN), 3, 'y'));
    if (Number.isFinite(result.aimYards)) {
      const select = document.createElement('button');
      select.type = 'button';
      select.textContent = 'ใช้ Spin '+spin+' กับลูกเอียง';
      select.setAttribute('aria-pressed','false');
      select.dataset.tiltSpin = String(spin);
      select.hidden=true;
      select.addEventListener('click',()=>usePhysicsTilt(result));
      card.append(select);
      const tiltPanel=document.createElement('div');
      tiltPanel.className='shot-basis';
      tiltPanel.hidden=true;
      tiltPanel.dataset.cardTilt=JSON.stringify({yards:result.aimYards,power:result.percent});
      card.append(tiltPanel);
    }
  } else {
    line('Aim ' + format(result.aimScreen, 3, '') + ' · Excel');
    line('ทิศเล็ง / Aim Yards ยังไม่ยืนยัน', 'shot-basis');
  }
  return card;
}

function showSelectedShot(result, simulated = false) {
  const spin = Number.isInteger(result.spin) ? result.spin : null;
  $('selected-shot').replaceChildren();
  if (result.status !== 'Unsupported' && (simulated || spin !== null)) {
    $('selected-shot').append(shotCard(result, spin, simulated));
  }
  $('shot-summary').dispatchEvent(new Event('tilt-cards'));
}

function showSpinCards(precision) {
  const options = $('actualSpin').value === '' ? precision?.options ?? [] : [];
  $('spin-cards').replaceChildren(...options.slice(0,2).map(({spin, result}) => shotCard(result, spin, true)));
  $('selected-shot').hidden=options.length>0;
  $('shot-summary').dispatchEvent(new Event('tilt-cards'));
  updateTiltSelection(JSON.parse($('final-slope-result').dataset.shotContext ?? '{}').spin ?? null);
  $('shot-summary-status').textContent = options.length
    ? ''
    : $('selected-shot').childElementCount ? 'ผลที่เลือก' : 'Unsupported · ยังไม่มีผล Spin จำนวนเต็ม';
}

function scheduleComparison() {
  const mode = $('engine-mode').value;
  const type = mode === 'physics' ? 'shot'
    : mode === 'hybrid' && !preferExcel(simulationBaseline, simulationInput) ? 'hybrid' : 'comparison';
  if (type === 'comparison' && ($('actualSpin').value !== '' || !Number.isFinite(simulationSeed.spin))) {
    showSpinCards();
    return;
  }
  $('shot-summary-status').textContent = 'กำลังคำนวณทางเลือก Spin…';
  comparisonTimer = setTimeout(() => startPhysics(type), 180);
}

function cancelPhysics() {
  physicsWorker?.terminate();
  physicsWorker = null;
  clearTimeout(physicsTimer);
  clearTimeout(comparisonTimer);
  $('physics-cancel').disabled = true;
}

// Read-only handoff. Ball Tilt never supplies input to either main engine.
function publishTiltContext(source = '', power = null, yards = null, physicsSlope = 0, spin = null) {
  const panel = $('final-slope-result');
  panel.dataset.shotContext = JSON.stringify({source,power,yards,physicsSlope,spin});
  panel.dispatchEvent(new Event('tilt-context'));
  updateTiltSelection(spin);
}

function updateTiltSelection(spin) {
  for (const button of $('shot-summary').querySelectorAll('[data-tilt-spin]')) {
    button.setAttribute('aria-pressed',String(spin!==null && Number(button.dataset.tiltSpin)===spin));
  }
}

function usePhysicsTilt(result) {
  publishTiltContext('Physics',result.percent,result.aimYards,
    $('physics-slope-confirmed').checked ? number('physics-slope') : 0,result.spin);
}

function clearSimulation() {
  cancelPhysics();
  $('selected-shot').replaceChildren();
  $('selected-shot').hidden=false;
  $('spin-cards').replaceChildren();
  $('shot-summary-status').textContent = 'กรอกข้อมูลให้ครบ';
  $('physics-output').hidden = true;
  $('physics-output').textContent = '';
  $('physics-alternatives').replaceChildren();
  $('physics-status').textContent = '';
  $('hybrid-status').textContent = '';
  $('precision-output').textContent = '';
  $('precision-native').textContent = '';
  document.body.dataset.hybrid = '';
  publishTiltContext();
}

$('engine-mode').addEventListener('change', () => {
  const mode = $('engine-mode').value;
  document.body.dataset.engine = mode;
  $('physics-panel').hidden = mode === 'excel';
  render();
});

function showHybrid(selection) {
  $('hybrid-status').textContent = 'Auto Hybrid · ' + (selection.engine === 'excel' ? 'Excel / ' : selection.engine === 'physics' ? 'Physics / ' : '') + selection.status + ' · ' + selection.reason.replace('เปรียบเทียบ Experimental ได้โดยกดเลือกเอง','แสดงทางเลือก Experimental แยกจากผล Excel');
  document.body.dataset.hybrid = selection.engine ?? 'blocked';
  if (!selection.engine) $('result').textContent = 'Auto Hybrid · ' + selection.status + ' · ' + selection.reason;
  if (selection.engine === 'excel') {
    showSelectedShot(selection.result);
    publishTiltContext('Excel',selection.result.percent);
  }
  if (selection.engine === 'physics') {
    $('result').textContent = 'Auto Hybrid · Physics Experimental · ' + selection.reason;
    showSimulation(selection.result);
    showPrecision(selection.precision);
  }
  showSpinCards(selection.precision);
}

function showPrecision(precision) {
  if (!precision) return;
  const lines=[];
  const signed=(value,digits)=>Math.abs(value)<0.5*10**(-digits)?(0).toFixed(digits):(value>0?'+':'')+value.toFixed(digits);
  if (precision.consistency) {
    const c=precision.consistency;
    lines.push('Caliper จาก Power เดิม ' + c.powerDerived.toFixed(6) + 'y · ใช้เปรียบเทียบเท่านั้น ยังไม่ชดเชย Spin');
  }
  for (const option of precision.options) {
    const r=option.result;
    if (r.status!=='Experimental') {
      lines.push('Spin '+option.spin+' · '+r.status+' · '+r.reason);
      continue;
    }
    const side=r.aimDegrees<0?'ซ้าย':r.aimDegrees>0?'ขวา':'ตรง';
    lines.push('Spin '+option.spin+' · Experimental · Caliper '+r.caliper.toFixed(3)+'y · Power '+r.percent.toFixed(5)+'% · Aim '+Math.abs(r.aimDegrees).toFixed(5)+'° '+side+
      ' · Aim Yards '+(Number.isFinite(r.aimYards)?Math.abs(r.aimYards).toFixed(4):'ไม่ทราบ')+'y · ΔCaliper จาก Raw '+signed(option.deltaCaliper,4)+'y · ΔPower จาก Raw '+signed(option.deltaPower,5)+'%');
    if(Number.isFinite(option.deltaAimModel))lines.push('เทียบ Physics Spin '+option.referenceSpin+': ΔCaliper '+signed(option.deltaCaliperModel,4)+'y · ΔPower '+signed(option.deltaPowerModel,5)+'% · ΔAim '+signed(option.deltaAimModel,6)+'° ในโมเดลเท่านั้น (− ซ้าย / + ขวา)');
    if(option.spin!==option.referenceSpin&&!option.deltaAimResolved)lines.push('ΔAim เล็กกว่าความละเอียดการจัดแนวของ Solver ประมาณ '+option.deltaAimResolution.toFixed(6)+'° · ยังแยกทิศชดเชยเล็กนี้ไม่ได้อย่างมั่นใจ');
    lines.push(option.reliability);
  }
  const trace=precision.sourceQuantization;
  if(trace?.status==='Source equation verified') {
    lines.push('สมการต้นทาง: Raw Caliper '+trace.rawCaliper.toFixed(6)+'y · Continuous Power Caliper '+trace.continuousCaliper.toFixed(6)+'y · RawCaliper/Range '+trace.rawCaliperEquivalentPercent.toFixed(6)+'% (ไม่ใช่ Power Raw) · 1 ช่องหน้าปัด '+trace.tickYards.toFixed(6)+'y');
    for(const option of precision.relaxedSourceOptions??[]) {
      lines.push(option.status==='Estimated'?'Source Estimated Spin '+option.requested+': Caliper '+option.caliper.toFixed(6)+'y · Powerควบคุมสมมติ '+option.controlPower.toFixed(6)+'% · ΔPower เทียบ Raw Power Excel '+signed(option.deltaPowerFromRawExcel,6)+'% · ΔCaliper '+signed(option.deltaCaliperFromRaw,6)+'y · Aim Unsupported · '+option.warning:'Source Estimated Spin '+option.requested+' · '+option.status+' · '+option.reason);
    }
    for(const option of precision.sourcePhaseOptions??[]) {
      lines.push(option.status==='Source phase only'?'เฟส Spin '+option.requested+' เท่านั้น: Powerสมมูล (ไม่ใช่ Power ยิงใหม่) '+option.power.toFixed(6)+'% · ΔPower '+option.deltaPower.toFixed(6)+'% · Raw Caliper '+option.rawCaliper.toFixed(6)+'y · Continuous '+option.continuousCaliper.toFixed(6)+'y · ยังไม่ยืนยันระยะตก':'Source phase Spin '+option.requested+' · '+option.status+' · '+option.reason);
    }
  } else if(trace)lines.push('สมการ Quantization: Unsupported · '+trace.reason);
  if (precision.quantized?.length) {
    lines.push('Quantized Solver · Experimental · ทดสอบขั้นของค่าที่แสดงกับแบบจำลอง ยังไม่ยืนยันขั้นที่เกมรับ');
    for (const row of precision.quantized) {
      const {grid,best,baseline} = row;
      const inputLabel = grid.control === 'caliper' ? 'กรอก Caliper ทีละ 0.1y' : 'กรอก Power ทีละ 0.01%';
      const label = 'Spin '+row.spin+' · '+inputLabel+' · Aim ขั้น '+grid.aimStep+'°';
      if (!best) { lines.push(label+' · ไม่พบจุดตัดระดับหลุม'); continue; }
      const side = best.aimDegrees < 0 ? 'ซ้าย' : best.aimDegrees > 0 ? 'ขวา' : 'ตรง';
      const control = grid.control === 'caliper'
        ? best.caliper.toFixed(1)+'y (Power สมมูล '+best.percent.toFixed(4)+'%)'
        : best.percent.toFixed(2)+'% (Caliper สมมูล '+best.caliper.toFixed(4)+'y)';
      lines.push(label+' · '+row.status+' · '+control+' · Aim '+Math.abs(best.aimDegrees).toFixed(grid.aimStep===0.01?2:4)+'° '+side+
        ' · คลาดในโมเดล '+(baseline?.miss.toFixed(4) ?? '—')+' → '+best.miss.toFixed(4)+'y');
    }
  }
  $('precision-output').textContent=lines.join('\n');
}
$('physics-slope').addEventListener('input', () => {
  $('physics-slope-confirmed').checked = false;
  refreshComparison();
});
$('physics-slope-confirmed').addEventListener('change', refreshComparison);
function refreshComparison() {
  clearSimulation();
  if (!simulationInput) return;
  const mode = $('engine-mode').value;
  if (mode === 'hybrid' && preferExcel(simulationBaseline, simulationInput)) {
    showHybrid(resolveHybrid(simulationInput, simulationBaseline));
  }
  if (mode === 'excel') {
    showSelectedShot(simulationBaseline);
    publishTiltContext('Excel',simulationBaseline.percent);
  }
  scheduleComparison();
}
$('physics-cancel').addEventListener('click', () => {
  cancelPhysics();
  $('physics-status').textContent = $('shot-summary-status').textContent = 'ยกเลิกการคำนวณแล้ว';
});

function showSimulation(sim) {
  $('precision-native').textContent = '';
  $('physics-status').textContent = sim.status === 'Experimental'
    ? 'Simulated / Experimental · ความคลาดเคลื่อนในเกมยังไม่ทราบ'
    : sim.status + ' · ' + sim.reason;
  if (sim.status !== 'Experimental') return;
  showSelectedShot(sim, true);
  usePhysicsTilt(sim);
  const f = value => value.toFixed(6);
  const direction = sim.aimDegrees < 0 ? 'ซ้าย' : sim.aimDegrees > 0 ? 'ขวา' : 'ตรง';
  $('physics-output').textContent = [
    'Caliper (ระยะไม้ × สัดส่วน Power) ' + f(sim.caliper) + 'y',
    'Power ' + f(sim.percent) + '% · Actual Spin ' + sim.spin,
    'Aim Final ' + f(Math.abs(sim.aimDegrees)) + '° ' + direction,
    Number.isFinite(sim.aimYards) ? 'Aim Yards ' + f(Math.abs(sim.aimYards)) + 'y ' + direction + ' (บนแนวระนาบระยะพิน)' : 'Aim Yards ไม่ทราบ · แนวเล็งไม่ตัดระนาบพินด้านหน้า',
    'จุดตัด X / Y / Z ' + [sim.landing.x, sim.landing.y, sim.landing.z].map(f).join(' / ') + 'y',
    'คลาด X / Y / Z ' + [sim.xError, sim.yError, sim.zError].map(f).join(' / ') + 'y · รวม ' + f(sim.miss) + 'y',
    'ความไวสูงสุดจาก Power ±0.1%, Aim ±0.01°, Spin ±1: ' + (sim.sensitivity.worstMiss?.toFixed(3) ?? 'ไม่ทราบ') + 'y',
    sim.sensitivity.complete ? 'ทดสอบความไวครบสองด้าน' : 'บางทิศของการเปลี่ยนค่าอยู่นอกช่วงที่ยิงได้',
    'แหล่งแบบจำลอง ' + sim.method + ' · ' + sim.reliability,
  ].join('\n');
  $('physics-output').hidden = false;
}

function showBestClubs(results) {
  const list = $('physics-alternatives');
  const header = document.createElement('p');
  header.textContent = 'เรียงตามขอบเขตความไวที่ทดสอบได้ ระยะพลาดจากการเปลี่ยนค่า และ residual · ทุกชุดยังไม่ยืนยันเกมจริง';
  list.append(header);
  results.forEach(row => {
    const entry = document.createElement('details');
    const summary = document.createElement('summary');
    const r = row.result;
    summary.textContent = [row.club, row.shot, 'PS' + row.ps, row.range == null ? '' : row.range + 'y', r?.status ?? row.status].filter(Boolean).join(' / ');
    entry.append(summary);
    const detail = document.createElement('p');
    if (r?.status === 'Experimental') {
      const side = r.aimDegrees < 0 ? 'ซ้าย' : r.aimDegrees > 0 ? 'ขวา' : 'ตรง';
      detail.textContent = 'Caliper ' + r.caliper.toFixed(2) + 'y · Power ' + r.percent.toFixed(3) + '% · Spin ' + r.spin +
        ' · Aim ' + Math.abs(r.aimDegrees).toFixed(4) + '° ' + side + ' · Aim Yards ' + (Number.isFinite(r.aimYards) ? Math.abs(r.aimYards).toFixed(3) : 'ไม่ทราบ') +
        'y · residual ' + r.miss.toFixed(6) + 'y · sensitivity ' + (r.sensitivity.worstMiss?.toFixed(3) ?? 'ไม่ทราบ') + 'y · ' + r.reliability;
    } else detail.textContent = r?.reason ?? row.reason;
    entry.append(detail);
    list.append(entry);
  });
}

function startPhysics(type) {
  if (!simulationInput) return;
  cancelPhysics();
  const input = {...simulationInput,
    physicsSlope:$('physics-slope').value === '' ? null : number('physics-slope'),
    physicsSlopeConfirmed:$('physics-slope-confirmed').checked};
  const worker = new Worker(new URL('./physics-worker.mjs', import.meta.url), {type:'module'});
  physicsWorker = worker;
  $('physics-cancel').disabled = false;
  $('physics-status').textContent = 'กำลังจำลอง · ยกเลิกได้';
  worker.onmessage = ({data}) => {
    if (physicsWorker !== worker) return;
    if (data.type === 'progress') {
      $('physics-status').textContent = 'Auto Best Club ' + data.done + '/' + data.total;
      return;
    }
    cancelPhysics();
    if (data.type === 'hybrid') showHybrid(data.selection);
    else if (data.type === 'shot' || data.type === 'comparison') {
      if (data.result) showSimulation(data.result);
      showPrecision(data.precision);
      showSpinCards(data.precision);
    }
    else if (data.type === 'best') {
      $('physics-status').textContent = 'Auto Best Club · Experimental';
      $('physics-alternatives').replaceChildren();
      showBestClubs(data.results);
    } else {
      $('physics-status').textContent = 'Unsupported · ' + data.reason;
      if (type !== 'best') showSpinCards();
    }
  };
  worker.onerror = () => {
    if (physicsWorker !== worker) return;
    cancelPhysics();
    $('physics-status').textContent = 'Simulator ทำงานไม่สำเร็จ · ลองใหม่ได้';
    if (type !== 'best') showSpinCards();
  };
  physicsTimer = setTimeout(() => {
    if (physicsWorker !== worker) return;
    cancelPhysics();
    $('physics-status').textContent = 'หมดเวลาค้นหา · ยังไม่พบผลที่ยืนยันได้ในเวลาที่กำหนด';
    if (type !== 'best') showSpinCards();
  }, type === 'best' ? 60000 : 20000);
  worker.postMessage({type, input, excel:simulationSeed, excelBaseline:simulationBaseline, sourceModel:models.find(model=>model.id===simulationSeed?.model), profiles:clubSet});
}
$('physics-run').addEventListener('click', () => {
  $('engine-mode').value = 'physics';
  document.body.dataset.engine = 'physics';
  refreshComparison();
});
$('physics-best').addEventListener('click', () => startPhysics('best'));
function synchronizeFormulaControls() {
  const choice = selected();
  const context = JSON.stringify([choice.club,choice.shot,choice.ps]);
  if (lastFormulaContext !== undefined && context !== lastFormulaContext) {
    $('spin').value = '';
    manual.delete('spin');
    formulaNotice = 'เปลี่ยนไม้/ท่าตี/PS · เลือกสูตรใหม่ด้วย Auto Spin Group';
  }
  lastFormulaContext = context;
  const resolved = resolveSpinGroup(selected());
  if (resolved.reset) {
    $('spin').value = '';
    manual.delete('spin');
    formulaNotice = resolved.reason;
  }
  for (const entry of $('spin').options) {
    entry.disabled = entry.value !== '' && !resolved.groups.includes(Number(entry.value));
    if (entry.value === '') entry.textContent = 'Auto · เลือกสูตรตามช็อต';
  }
  synchronizeActualSpin();
}

function synchronizeActualSpin() {
  const {club,shot,ps}=selected();
  const nativeLimit=supportsNativeShot({club,shot,ps}) && Number($('native-profile').dataset.extendedSpinLimit);
  const limit=nativeLimit || actualSpinLimit(clubSet[club]);
  for (const entry of $('actualSpin').options) entry.disabled = entry.value !== '' && Number(entry.value)>limit;
}
$('native-profile').addEventListener('native-profile-update',()=>{
  synchronizeActualSpin();
  const choice=selected();
  if (choice.club==='6I' && supportsNativeShot(choice) && ['profile','unset'].includes(rangeSource)) {
    useSavedClubDistance();
    render();
  }
});

function refreshWindHistory() {
  const wind = $('wind');
  const value = wind.value;
  wind.querySelector('optgroup[data-history]')?.remove();
  const entries = smart.suggest('wind', '', $('historyOrder').value)
    .filter(row => Number.isInteger(row.value) && row.value >= 1 && row.value <= 9);
  if (!entries.length) return;
  const group = document.createElement('optgroup');
  group.dataset.history = '';
  group.label = $('historyOrder').value === 'frequent' ? 'แรงลมที่ใช้บ่อย' : 'แรงลมล่าสุด';
  for (const row of entries) group.append(Object.assign(option(row.value), {textContent:row.value + 'm'}));
  wind.prepend(group);
  wind.value = value;
}
$('historyOrder').addEventListener('change', () => { refreshWindHistory(); saveDraft(); });
$('wind').addEventListener('focus', refreshWindHistory);
$('wind').addEventListener('input', () => { $('wind-speed-status').textContent=''; });

const quickFields = ['club','shot','ps','clubDistance','distance','height','wind','angle'];
const needsQuickInput = id => {
  if (id === 'club' || id === 'shot') return !$(id).value;
  const value = number(id);
  return !Number.isFinite(value) || (id === 'angle' && (value < 0 || value > 360));
};
let reviewCaptureInputs = false;

function updateQuickInputReview() {
  const missing = reviewCaptureInputs ? quickFields.filter(needsQuickInput) : [];
  for (const id of quickFields) {
    if (missing.includes(id)) $(id).setAttribute('aria-invalid','true');
    else $(id).removeAttribute('aria-invalid');
  }
  $('quick-input-review').textContent = missing.length ? 'ตรวจช่องที่ไฮไลต์ก่อนดูผลยิง' : '';
  return missing.length;
}

$('fold-shot-inputs').addEventListener('click',()=>{
  const drawer = $('shot-input-details');
  drawer.open = false;
  drawer.querySelector('summary')?.focus();
});

function render() {
  delete $('shot-summary').dataset.v8Shot;
  privateReferences.update({});
  $('physics-slope-confirmed').checked = false;
  simulationInput = null;
  simulationSeed = {};
  simulationBaseline = null;
  $('physics-run').disabled = true;
  clearSimulation();
  synchronizeFormulaControls();
  saveDraft();
  const customLie = $('lie').value === 'custom';
  const customResolution = $('resolution').value === 'custom';
  $('customLie').hidden = !customLie;
  $('customResolution').hidden = !customResolution;

  const choice = selected();
  const row = clubSet[choice.club];
  const shotLabel=({dunk:'Dunk',tomahawk:'Tomahawk',spike:'Spike'})[choice.shot]??$('shot').selectedOptions[0]?.textContent;
  const withUnit = (id,unit) => Number.isFinite(number(id)) ? $(id).value.trim()+unit : '—';
  $('quick-shot').textContent=[choice.club||'เลือกไม้',choice.shot ? shotLabel : 'ยืนยันท่าตี',
    Number.isInteger(choice.ps) ? (choice.ps ? 'PS'+choice.ps:'Normal') : 'ยืนยัน PS',
    withUnit('clubDistance','y'), 'หลุม '+withUnit('distance','y'),
    'สูง '+withUnit('height','m'), 'ลม '+withUnit('wind','m'), withUnit('angle','°')].join(' · ');
  updateQuickInputReview();
  $('club-distance-status').textContent = rangeSource === 'pending' ? 'กำลังอ่านระยะไม้จากภาพ'
    : rangeSource === 'ocr' ? 'ระยะรวมจากภาพ'
    : rangeSource === 'manual' && Number.isFinite(choice.distance) ? 'ระยะรวมที่กรอกเอง'
    : rangeSource === 'profile' && choice.club==='6I' && supportsNativeShot(choice) ? 'ระยะรวมจาก 6I Player Profile'
    : rangeSource === 'profile' && Number.isFinite(choice.distance) ? 'ระยะรวมจากชุดไม้ที่บันทึก'
    : !choice.club || !Number.isFinite(choice.ps) ? 'เลือกหัวไม้และ Power Shot หรือกรอกระยะรวมเอง'
    : !Number.isFinite(row?.base) ? 'ยังไม่มีระยะชุดไม้ที่บันทึกไว้ · กรอกระยะรวมเองได้'
    : effectiveDistance(row,choice.ps) === null ? 'ยังไม่มีโบนัส PS ที่เลือกในชุดไม้ · กรอกระยะรวมเองได้'
    : 'กรอกระยะรวมเองหรือเลือก PS เพื่อใช้ระยะจากชุดไม้';
  const matchedProfiles = choice.club && Number.isFinite(choice.distance) && Number.isFinite(choice.ps)
    ? candidates({...choice,spin:null}).filter(profile => profile.distance === choice.distance)
    : [];
  const direction = number('angle');
  const groups = [...new Set(matchedProfiles.filter(profile => !Number.isFinite(direction) ||
    selectShot(models,{...choice,spin:profile.spin},direction).model?.status === 'compiled')
    .map(profile => profile.spin))];
  $('profile-choices').textContent = (groups.length
    ? `สูตรตรงระยะ ${choice.distance}y · Spin Group ${groups.join(' / ')} · เลือกกลุ่มใน Advanced`
    : '') + (formulaNotice ? ' · '+formulaNotice : '');
  $('dial-face').toggleAttribute('data-empty', !Number.isFinite(direction));
  if (Number.isFinite(direction)) $('dial-face').style.setProperty('--bearing', direction + 'deg');
  const ps = number('ps');
  const input = {distance:number('distance'), height:number('height'), wind:number('wind'),
    slope:number('slope'), lie:number(customLie ? 'lieValue' : 'lie'),
    screenMultiplier:number(customResolution ? 'screenMultiplier' : 'resolution')};

  $('metrics').hidden = $('metrics-note').hidden = true;
  $('technical').textContent = '';
  const known=value=>Number.isFinite(value)?value:null;
  const shotContext={club:choice.club,shot:choice.shot,ps:known(ps),
    normalRange:known(ps===0?choice.distance:(rangeSource==='profile'?clubSet[choice.club]?.base:null)),
    effectiveRange:known(choice.distance),...Object.fromEntries(Object.entries(input).map(([k,v])=>[k,known(v)])),
    angle:known(direction),spinRequest:$('actualSpin').value===''?null:known(number('actualSpin'))};
  calibrationUI?.update({baseline:null,context:shotContext});
  if (!choice.club || !choice.shot || ![choice.distance,direction,ps,...Object.values(input)].every(Number.isFinite)) {
    $('result').textContent = 'กรอกข้อมูลให้ครบ';
    return;
  }

  if (direction < 0 || direction > 360) {
    $('result').textContent = $('shot-summary-status').textContent = 'Unsupported · มุมหน้าปัดต้องอยู่ระหว่าง 0° ถึง 360°';
    return;
  }
  $('wind-slider').value = (direction + 360) % 360;
  const wind = excelWind(direction);
  if ($('actualSpin').value !== '') input.spin = number('actualSpin');
  input.maxSpin = actualSpinLimit(clubSet[choice.club]);
  const result = evaluateClubShot(models,choice,direction,input,$('allow-estimates').checked);
  simulationInput = {...input, course:$('cal-course').value.trim(), hole:$('cal-hole').value.trim(), club:choice.club, shot:choice.shot, ps, psBonus:ps === 0 ? 0 : row?.[ps === 1 ? 'ps1' : 'ps2'], range:choice.distance, angle:direction};
  $('shot-summary').dataset.v8Shot=JSON.stringify({...simulationInput,activeClubProfile:row,rangeSource});
  simulationSeed = result.status === 'Unsupported' ? {} : result;
  simulationBaseline = result;
  privateReferences.update(simulationInput);
  const consistency=caliperConsistency(result,choice.distance);
  $('precision-status').textContent=consistency && !Number.isInteger(result.spin)
    ? 'Excel Spin ทศนิยม · ยังไม่มีคำแนะนำ Spin จำนวนเต็มจากสูตรตรง · ดูทางเลือก Experimental ด้านบน'
    : result.status==='Unsupported' ? 'ยังไม่มีผล Excel ที่ใช้ได้ · ตรวจ Physics Experimental ได้' : 'Excel Raw อยู่ในรายละเอียด';
  if(consistency)$('precision-status').textContent='Raw Excel Caliper '+consistency.rawCaliper.toFixed(6)+'y · Continuous Power Caliper '+consistency.powerDerived.toFixed(6)+'y (เลขคณิตเท่านั้น) · '+$('precision-status').textContent;
  if (result.status!=='Unsupported' && Number.isInteger(result.spin) && result.spin>=0 && result.spin<=input.maxSpin) {
    $('precision-native').textContent='สูตร Excel · Caliper '+result.caliper.toFixed(2)+'y · Power '+result.percent.toFixed(5)+'% · Actual Spin '+result.spin+
      '\nAim '+(Number.isFinite(result.aimScreen)?result.aimScreen.toFixed(5):'ไม่ทราบ')+' หน่วย Excel · องศาเกม / ทิศเล็ง / Aim Yards ยังไม่ยืนยัน';
  }


  $('physics-run').disabled = false;
  const longitudinal = wind.crosswind ? 'ลมขวาง' : wind.side === 'head' ? 'ลมต้าน' : 'ลมส่ง';
  const lateral = {left:'พัดไปซ้าย',right:'พัดไปขวา'}[wind.lateral];
  const side = input.wind === 0 ? 'ลมสงบ' : [longitudinal,lateral].filter(Boolean).join(' · ');
  const aimPb = aimPbPresentation(result,input.screenMultiplier);
  const aimCalibration=calibrationUI?.update({baseline:result,context:shotContext});
  $('technical').textContent = JSON.stringify({...result,aimPb,aimCalibration,actualSpinLimit:input.maxSpin,formulaNotice,excelAngle:wind.angle,windSide:side},null,2);
  const mode = $('engine-mode').value;
  if (mode === 'hybrid' && preferExcel(result, simulationInput)) showHybrid(resolveHybrid(simulationInput, result));
  if (mode === 'excel') {
    showSelectedShot(result);
    publishTiltContext('Excel',result.percent);
  }
  scheduleComparison();
  if (result.status === 'Unsupported') {
    $('result').textContent = 'Unsupported · ' + result.reason;
    return;
  }
  $('result').textContent = result.status === 'Recovered'
    ? 'Recovered · สูตรกู้คืน · '+side+' · '+result.source+' · '+result.recovery.cell
    : result.status === 'Estimated'
    ? (result.method === 'extrapolation' ? 'ประมาณนอกช่วง · ความไม่แน่นอนสูง · ' : 'ประมาณในช่วง · ') + side
    : result.method === 'workbook-parameter' ? 'สูตรต้นทางตามระยะ · ' + side : 'สูตรตรง Excel · ' + side;
  const hwi = result.hwiCoefficient;
  $('hwiOutput').textContent = hwi ? hwi.value.toFixed(3) : '—';
  $('hwi-label').textContent = hwi ? 'HWI · ' + hwi.basis : 'HWI · สูตร';
  const playable = result.playableSpin;
  $('spin-label').textContent = playable == null ? 'Spin · Excel' : 'Spin ที่ใช้ยิง';
  const sign = value => value < 0 ? '−' : value > 0 ? '+' : '0';
  $('metrics-note').textContent = (aimPb
    ? 'Excel ที่สเกล '+aimPb.workbook.screenMultiplier+' · เครื่องหมาย PB '+sign(aimPb.signs.pb)+
      ' / Aim '+sign(aimPb.signs.aim)+' · หน่วยและทิศเล็งในเกมยังไม่ยืนยัน'
    : 'Aim และ PB ตามสเกล Excel · หน่วยและทิศเล็งในเกมยังไม่ยืนยัน') +
    (playable == null ? ' · Spin จำนวนเต็ม: Unsupported · แสดงผลอ้างอิง Excel' : '') +
    (result.spinGroup == null ? '' : ' · Spin Group ' + result.spinGroup) + ' · Actual Spin สูงสุด '+input.maxSpin +
    (result.recoveredAnchors ? ' · ใช้จุดอ้างอิง Recovered: '+result.recoveredAnchors.map(r=>r.recovery.cell).join(', ') : '') +
    (result.status==='Estimated' ? ' · อ้างอิง '+result.source : '');
  $('power').textContent = result.percent.toFixed(2) + '%';
  $('power').dataset.percent = String(result.percent);
  $('caliper').textContent = result.caliper.toFixed(2) + 'y';
  $('aim').textContent = result.aimScreen?.toFixed(3) ?? '—';
  $('spinOutput').textContent = playable == null ? result.spin.toFixed(3) : String(playable);
  $('pb').textContent = result.pbScreen?.toFixed(3) ?? '—';
  $('metrics').hidden = $('metrics-note').hidden = false;
}

let clubSet = loadClubSet(localStorage);
let rangeSource = 'unset';

function useSavedClubDistance() {
  const choice=selected();
  const {club,ps}=choice;
  const nativeIron=club==='6I' && supportsNativeShot(choice);
  const nativeRange=Number($('native-profile').dataset[ps?'ironPS1':'ironNormal']);
  const distance=nativeIron
    ? (Number.isFinite(nativeRange) && nativeRange>0 ? nativeRange : ironProfileRange(DEFAULT_PLAYER,ps))
    : effectiveDistance(clubSet[club] ?? {},ps);
  $('clubDistance').value = distance ?? '';
  manual.delete('clubDistance');
  rangeSource = 'profile';
}

for (const club of clubs) {
  $('profile-club').append(Object.assign(option(club),{textContent:club}));
  if (![...$('club').options].some(item=>item.value===club)) {
    $('club').append(Object.assign(option(club),{textContent:club}));
  }
}
function showClubProfile() {
  const club = $('profile-club').value;
  const resolved = $('related-woods').checked ? withRelatedWoods(clubSet) : clubSet;
  const row = resolved[club] ?? {};
  for (const field of profileFields) $('profile-'+field).value = row[field] ?? '';
  $('profile-message').textContent = row.inferred ? row.relation+' · แก้แล้วกดบันทึกได้' : '';
}
$('profile-club').addEventListener('change',showClubProfile);
$('related-woods').addEventListener('change',()=>{ showClubProfile(); saveDraft(); });
$('allow-estimates').addEventListener('change',render);
$('save-profile').onclick = () => {
  try {
    const values = Object.fromEntries(profileFields.map(field=>[field,$('profile-'+field).value]));
    clubSet = saveClubSet(localStorage,{...clubSet,[$('profile-club').value]:values});
    $('profile-message').textContent = 'บันทึกแล้ว';
    if ($('profile-club').value === $('club').value) useSavedClubDistance();
    render();
  } catch (error) {
    $('profile-message').textContent = error.message;
  }
};
$('recommend-clubs').onclick = () => {
  const box = $('club-results');
  box.replaceChildren();
  const read = (id,custom) => number($(id).value === 'custom' ? custom : id);
  const direction = number('angle');
  const input = {distance:number('distance'),height:number('height'),wind:number('wind'),
    slope:number('slope'),lie:read('lie','lieValue'),screenMultiplier:read('resolution','screenMultiplier')};
  if (![direction,...Object.values(input)].every(Number.isFinite)) {
    box.textContent = 'กรอกข้อมูลช็อตให้ครบก่อนเปรียบเทียบ';
    return;
  }
  const resolvedSet = $('related-woods').checked ? withRelatedWoods(clubSet) : clubSet;
  const set = Object.fromEntries(Object.entries(resolvedSet).map(([club,row])=>[club,{...row,maxSpin:actualSpinLimit(row)}]));
  const options = recommendClubs(models,set,direction,input,$('allow-estimates').checked);
  if (!options.length) {
    box.textContent = 'ไม่พบสูตรที่รองรับชุดไม้ ระยะ และ Spin ที่บันทึกไว้สำหรับช็อตนี้';
    return;
  }
  const shotLabel = value => [...$('shot').options].find(option=>option.value===value)?.textContent ?? value;
  const value = (number,digits) => Number.isFinite(number) ? number.toFixed(digits) : '—';
  for (const {choice,result,relation} of options) {
    const card = document.createElement('article');
    const label = `${choice.club} · ${shotLabel(choice.shot)} · ${choice.distance}y · PS ${choice.ps} · s${choice.spin}`;
    const title = Object.assign(document.createElement('strong'),{textContent:label});
    const status = result.status === 'Estimated'
      ? result.method === 'extrapolation' ? 'ประมาณนอกช่วง' : 'ประมาณ'
      : result.status==='Recovered' ? 'Recovered · '+result.recovery.cell+' · '+result.source : 'สูตรตรงระยะ';
    const summary = Object.assign(document.createElement('p'),{textContent:
      `${status} · Caliper ${value(result.caliper,2)}y · Power ${value(result.percent,2)}% · Spin ${value(result.spin,3)} · Aim Excel ${value(result.aimScreen,3)} · PB Excel ${value(result.pbScreen,3)}${relation ? ' · '+relation : ''}`});
    const use = Object.assign(document.createElement('button'),{type:'button',textContent:'ใช้ตัวเลือกนี้'});
    use.onclick = () => {
      for (const [id,v] of Object.entries({club:choice.club,shot:choice.shot,ps:choice.ps,spin:'',clubDistance:choice.distance,actualSpin:''})) {
        $(id).value = v;
        manual.add(id);
      }
      rangeSource = 'manual';
      render();
    };
    card.append(title,summary,use);
    box.append(card);
  }
};
showClubProfile();

for (const id of ['resolution','screenMultiplier']) $(id).addEventListener('input', render);
for (const id of ['club','shot','ps','spin']) {
  $(id).addEventListener('change', () => {
    if (id === 'club' && $('club').value !== '6I' && $('shot').value === 'iron') $('shot').value = 'dunk';
    if (id === 'shot') {
      manual.add('shot');
      const shot = $('shot').value;
      // Apply the preset only when a shot is chosen. Rendering, restoring a
      // draft and switching clubs must respect a subsequent manual PS choice.
      let defaultPS;
      if (shot === 'tomahawk' || shot === 'spike' || shot === 'cobra') defaultPS = '1';
      else if (shot === 'dunk') defaultPS = '0';
      else if ($('engine-mode').value === 'excel') {
        const supported = supportedPowerShots(selected());
        if (supported.length && !supported.includes(number('ps'))) defaultPS = String(supported[0]);
      }
      if (defaultPS !== undefined && defaultPS !== $('ps').value) {
        $('ps').value = defaultPS;
        manual.add('ps');
        useSavedClubDistance();
      } else if ($('club').value==='6I' && !manual.has('clubDistance')) {
        useSavedClubDistance();
      }
    }
    if (id === 'spin') formulaNotice = '';
    if (['shot','ps'].includes(id)&&$('photo-shot-mode').textContent&&$('shot').value&&$('ps').value) {
      $('photo-shot-mode').textContent='ใช้ท่าและ PS ที่เลือกเอง';
    }
    if (id === 'club' || id === 'ps') {
      manual.add(id);
      useSavedClubDistance();
    }
    render();
  });
}
const manual=new Set();

// V5.1: Last form state is independent of the existing history and profiles.
// Only allowlisted scalar controls are persisted; images and results are not stored.
const draftKey = 'pangyaxlab.v5.lastInput.v1';
const draftFields = ['club','shot','ps','clubDistance','distance','height','wind','angle',
  'lie','lieValue','slope','actualSpin','spin','resolution','screenMultiplier','image-axis','historyOrder'];
const draftChecks = ['allow-estimates','related-woods'];
function saveDraft() {
  try {
    const values = Object.fromEntries(draftFields.map(id => [id,$(id).value]));
    const checks = Object.fromEntries(draftChecks.map(id => [id,$(id).checked]));
    const state = {version:1,values,checks,rangeSource,manual:[...manual].filter(id=>draftFields.includes(id))};
    const encoded = JSON.stringify(state);
    if (localStorage.getItem(draftKey) !== encoded) localStorage.setItem(draftKey,encoded);
    const status = $('draft-status');
    if (status?.dataset.error) {
      delete status.dataset.error;
      status.textContent = '';
    }
  } catch {
    const status = $('draft-status');
    if (status) {
      status.dataset.error = 'true';
      status.textContent = 'ไม่สามารถบันทึกค่าล่าสุดในเบราว์เซอร์นี้ได้';
    }
  }
}
function restoreDraft() {
  try {
    const state = JSON.parse(localStorage.getItem(draftKey));
    if (state?.version !== 1 || !state.values || typeof state.values !== 'object') return;
    for (const id of draftFields) {
      const field = $(id), value = state.values[id];
      if (typeof value !== 'string') continue;
      if (field.tagName === 'SELECT' && ![...field.options].some(option=>option.value===value)) continue;
      field.value = value;
    }
    for (const id of draftChecks) if (typeof state.checks?.[id] === 'boolean') $(id).checked = state.checks[id];
    if (Array.isArray(state.manual)) for (const id of state.manual) if (draftFields.includes(id)) manual.add(id);
    if (['manual','profile','ocr'].includes(state.rangeSource)) rangeSource = state.rangeSource;
    else if ($('clubDistance').value !== '') rangeSource = 'manual';
    if ($('angle').value !== '') $('angle-status').textContent = 'มุมล่าสุด ' + $('angle').value + '° · แกนยังไม่ยืนยัน';
    const status = $('draft-status');
    if (status) status.textContent = 'คืนค่าล่าสุดแล้ว · ไม่รวมภาพต้นฉบับ';
  } catch {
    // An invalid or blocked draft must not prevent calculator initialization.
  }
}

function editShotInput({target}) {
  manual.add(target.id);
  if (target.id === 'clubDistance') rangeSource = 'manual';
  if (!['club','shot','ps','spin'].includes(target.id)) render();
}

function recordShotInput({target}) {
  const id = target.id;
  if (keys.includes(id) && Number.isFinite(number(id))) {
    smart.record(id === 'clubDistance' ? 'normal' : id,target.value);
  }
  if (Number.isFinite(number('distance')) && Number.isFinite(number('height'))) {
    smart.pair($('distance').value,$('height').value);
  }
  if (id === 'distance') history.record('distance',target.value);
  if (id === 'height' && Number.isFinite(number('height'))) history.record('elevation',target.value);
  render();
}

for (const id of ['inputs','advanced-shot-inputs']) {
  $(id).addEventListener('input',editShotInput);
  $(id).addEventListener('change',recordShotInput);
}
$('height').addEventListener('input',() => { $('height-status').textContent = ''; });
$('height-sign').addEventListener('click',() => {
  const input = $('height');
  const value = input.value.trim();
  input.value = value.startsWith('-') ? value.slice(1) : '-' + value.replace(/^\+/, '');
  input.dispatchEvent(new Event('input',{bubbles:true}));
  input.focus();
  input.setSelectionRange(input.value.length,input.value.length);
});
const dropdowns = [...document.querySelectorAll('[data-history-field]')];
function closeDropdowns() {
  for (const button of dropdowns) {
    button.setAttribute('aria-expanded','false');
    $(button.dataset.historyField+'Menu').hidden = true;
  }
}
function openDropdown(button) {
  const field = button.dataset.historyField;
  const menu = $(field+'Menu');
  if (!menu.hidden) return;
  closeDropdowns();
  const key = field === 'clubDistance' ? 'normal' : field;
  const suggestions = field === 'clubDistance' ? candidates(selected()).map(p => p.distance) : [];
  const legacyKey = field === 'height' ? 'elevation' : field === 'clubDistance' ? 'normal:'+$('club').value : field;
  const values = [...new Set([
    ...suggestions,
    ...smart.suggest(key,'',$('historyOrder').value).map(entry => entry.value),
    ...history.recent(legacyKey).map(Number),
  ])].slice(0,20);
  menu.replaceChildren();
  if (!values.length) menu.append(Object.assign(document.createElement('span'),{textContent:'ยังไม่มีประวัติ'}));
  for (const value of values) {
    const entry = Object.assign(document.createElement('button'),{type:'button',textContent:String(value)});
    entry.addEventListener('pointerdown', event => {
      if (document.activeElement === $(field)) event.preventDefault();
    });
    entry.onclick = () => {
      $(field).value = value;
      $(field).dispatchEvent(new Event('input',{bubbles:true}));
      $(field).dispatchEvent(new Event('change',{bubbles:true}));
      closeDropdowns();
      if (document.activeElement !== $(field)) button.focus();
    };
    menu.append(entry);
  }
  menu.hidden = false;
  button.setAttribute('aria-expanded','true');
  keepHistoryVisible();
}
function keepHistoryVisible() {
  const input = document.activeElement;
  const field = input?.closest('.history-field');
  const menu = field?.querySelector('.history-menu:not([hidden])');
  const viewport = window.visualViewport;
  if (!menu || !viewport) return;
  const top = input.getBoundingClientRect().top;
  const bottom = menu.getBoundingClientRect().bottom;
  const visibleBottom = viewport.offsetTop + viewport.height;
  if (bottom > visibleBottom && top > viewport.offsetTop + 8) {
    window.scrollBy(0, Math.min(bottom - visibleBottom + 8, top - viewport.offsetTop - 8));
  }
}
window.visualViewport?.addEventListener('resize', keepHistoryVisible);
for (const button of dropdowns) {
  const input = $(button.dataset.historyField);
  input.addEventListener('focus', () => openDropdown(button));
  input.addEventListener('click', () => openDropdown(button));
  button.addEventListener('pointerdown', event => {
    if (document.activeElement === input) event.preventDefault();
  });
  button.addEventListener('click', () => {
    if ($(button.dataset.historyField+'Menu').hidden) openDropdown(button);
    else closeDropdowns();
  });
}
document.addEventListener('focusin', event => {
  if (!event.target.closest('.history-field')) closeDropdowns();
});
document.addEventListener('click',event => {
  if (!event.target.closest('.history-field')) closeDropdowns();
});
document.addEventListener('keydown', event => { if (event.key === 'Escape') closeDropdowns(); });

let generation = 0;
let imageReading = null;
let cropSelected = false;

function chooseAngle(angle) {
  $('angle').value = (Math.round(((angle % 360) + 360) % 360 * 10) % 3600) / 10;
  manual.add('angle');
  $('angle-status').textContent = 'มุมที่เลือกเอง ' + $('angle').value + '°';
  render();
}

$('wind-slider').addEventListener('input', event => chooseAngle(Number(event.target.value)));
$('angle-minus').onclick = () => chooseAngle((number('angle') || 0) - 1);
$('angle-plus').onclick = () => chooseAngle((number('angle') || 0) + 1);

function showAngle(reading, apply = true) {
  imageReading = reading;
  const axis = $('image-axis').value;
  const angle = screenshotWind(reading, axis);
  const image = reading?.originalCrop ?? reading?.crop;
  $('dial-original').hidden = !image;
  if (image) $('dial-original').src = image;
  else $('dial-original').removeAttribute('src');

  const panel = $('angle-review');
  panel.replaceChildren();
  for (const bearing of reading?.review ?? []) {
    const choice = axis === 'mirrored' ? (360 - bearing) % 360 : bearing;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'เลือก ' + choice.toFixed(1) + '°';
    button.onclick = () => chooseAngle(Number(choice.toFixed(1)));
    panel.append(button);
  }
  panel.hidden = !panel.childElementCount;
  const previousAngle=$('angle').value;
  if (apply) $('angle').value = angle?.dial ?? '';
  $('angle-status').textContent = angle
    ? 'มุมจากภาพ ' + angle.dial + '° · แกนยังไม่ยืนยัน' + (apply ? '' : ' · คงมุมที่กรอกเอง')
    : 'อ่านมุมไม่ได้ [' + [reading?.reason ?? reading?.status ?? 'IMAGE_DECODE', reading?.reviewReason]
      .filter(Boolean).join(' / ') + '] · เลือกกรอบหรือกรอกมุมเอง';
  if (document.getElementById('shot-input-details').open) $('wind-tools').open = true;
  if($('angle').value!==previousAngle)render();
}

$('image-axis').addEventListener('change', () => {
  if (imageReading) showAngle(imageReading, !manual.has('angle'));
  else saveDraft();
});
const showWindCrop = initWindCrop($, reading => {
  cropSelected = true;
  manual.delete('angle');
  showAngle(reading);
});

function applyOcrField(field, value) {
  const id = {distance:'distance',elevation:'height',wind:'wind',club:'club',range:'clubDistance'}[field];
  if (!id || value == null || manual.has(id) || (field === 'range' && rangeSource !== 'pending')) return false;
  if (field === 'club' && !clubs.includes(value)) return false;
  if ($(id).value===String(value)) return false;
  $(id).value = value;
  if (field === 'range') rangeSource = 'ocr';
  else if (field === 'club' && !manual.has('clubDistance') &&
    (rangeSource === 'profile' || effectiveDistance(clubSet[value] ?? {},number('ps'))!==null)) useSavedClubDistance();
  return true;
}

// The displayed number can be base or powered. It corroborates a badge only
// when a different saved wood is the unique match; it never supplies a club.
function checkClubRange(range) {
  const club=$('club').value, ps=number('ps');
  if(manual.has('club') || !conflictingWoodRange(club,ps,range,clubSet)) return false;
  $('club').value='';
  if(!manual.has('clubDistance')) $('clubDistance').value='';
  $('capture-club-status').textContent='หัวไม้และระยะในภาพขัดกับชุดไม้ · กรุณาเลือกหัวไม้';
  return true;
}

let pendingManualCrop;
$('manual-crop').addEventListener('toggle',()=>{
  if(!$('manual-crop').open || !pendingManualCrop) return;
  const file=pendingManualCrop;
  pendingManualCrop=null;
  void showWindCrop(file,true);
});

$('photo').addEventListener('change', async () => {
  const file = $('photo').files[0];
  if (!file) return;
  $('photo').value = '';
  const start=performance.now();
  const token = ++generation;
  reviewCaptureInputs = false;
  $('shot-input-details').open = false;
  const timing={};
  const current = () => token === generation;
  const mark=label=>{
    if(!current()) return;
    timing[label]=+(performance.now()-start).toFixed(1);
    $('photo-shot-mode').dataset.timing=JSON.stringify(timing);
  };
  $('photo-shot-mode').dataset.timing='{}';
  delete $('photo-shot-mode').dataset.ocrStats;
  $('lie').value = '100';
  $('lieValue').value = '100';
  $('physics-slope').value = '';
  rangeSource = 'pending';
  imageReading = null;
  cropSelected = false;
  manual.clear();
  for(const k of ['distance','height','wind','angle','clubDistance','club','shot','ps']) $(k).value='';
  $('dial-original').hidden = true;
  $('dial-original').removeAttribute('src');
  $('angle-review').replaceChildren();
  $('angle-review').hidden = true;
  $('angle-status').textContent = 'กำลังอ่านหน้าปัดลม';
  $('wind-slider').value = '0';
  closeDropdowns();
  $('ocr').textContent = 'กำลังอ่านภาพ';
  $('photo-shot-mode').textContent = 'กำลังอ่านแถบ Power';
  $('height-status').textContent = '';
  $('wind-speed-status').textContent = '';
  $('capture-club-status').textContent='';
  void showWindCrop(null);
  pendingManualCrop=file;
  render();

  const status=[];
  let detectedMode=null;
  const detect=async()=>{
    try{
      const {image}=await captureFrame(file);
      if(!current()) return;
      mark('decoded');
      detectedMode=readMainPower(image).mode;
      mark('power');
    }catch{}
    if(!current()) return;
    if(manual.has('shot')||manual.has('ps')) {
      $('photo-shot-mode').textContent='คงท่าและ PS ที่เลือกเอง';
      return;
    }
    if(!detectedMode) {
      $('photo-shot-mode').textContent='อ่านแถบ Power ไม่ได้ · เลือกท่าและ PS เพื่อคำนวณ';
      return;
    }
    $('shot').value=detectedMode==='power'?'tomahawk':'dunk';
    $('ps').value=detectedMode==='power'?'1':'0';
    if(detectedMode==='power')rangeSource=manual.has('clubDistance')?'manual':'profile';
    if(!manual.has('clubDistance')&&effectiveDistance(clubSet[$('club').value]??{},number('ps'))!==null)useSavedClubDistance();
    $('photo-shot-mode').textContent=detectedMode==='power'?'แถบแดง · Tomahawk PS1':'แถบน้ำเงิน · Dunk Normal';
    render();
  };
  const detected=detect();
  const ocr = inspectShotHud(file,()=>{},(field,result)=>{
    if(!current()) return;
    mark(field);
    if(field==='wind' && result.value===0) result={...result,value:null,reason:'OCR_WIND_OUT_OF_RANGE'};
    if(field==='wind' && !manual.has('wind')) {
      $('wind-speed-status').textContent=result.value==null?'อ่านแรงลมไม่สำเร็จ · เลือก 1–9m':'';
    }
    let changed=false;
    if(field==='range'&&checkClubRange(result.value)) changed=true;
    else if(field!=='range'||detectedMode==='normal') changed=applyOcrField(field,result.value);
    if(field==='club'&&result.value==null&&!manual.has('club')) $('capture-club-status').textContent='อ่านหัวไม้ไม่ได้ · เลือกจากชุดไม้';
    if(field==='elevation'&&!manual.has('height')) $('height-status').textContent=result.value==null?'อ่านความสูงไม่ได้ · กรอกเองได้':'';
    status.push(field+'：'+(result.value??result.reason)+' ('+(result.confidence??0)+'/100)');
    $('ocr').textContent=status.join(' · ');
    if(changed) render();
  },current,undefined,{elevationPunctuation:true,mainPowerBar:true,loadImage:captureFrame,fastCapture:true,sessionOcr:true,omitMode:true,
    onStats:stats=>{$('photo-shot-mode').dataset.ocrStats=JSON.stringify(stats);}
  }).catch(()=>{
    if(current()) $('ocr').textContent='อ่านตัวเลขจากภาพไม่ได้';
  });

  const reading=await readWind(file).catch(()=>({status:'Failed',reason:'IMAGE_DECODE'}));
  if(current()&&!cropSelected) {
    mark('windAngle');
    showAngle(reading,!manual.has('angle'));
  }
  await Promise.all([ocr,detected]);
  if(current()) {
    if((rangeSource==='pending'||($('club').value==='6I'&&rangeSource==='profile'))&&!manual.has('clubDistance')&&$('club').value) {
      const before=$('clubDistance').value;
      useSavedClubDistance();
      if($('clubDistance').value!==before)render();
    }
    reviewCaptureInputs = true;
    if (updateQuickInputReview()) $('shot-input-details').open = true;
    mark('ocrDone');
  }
});

restoreDraft();
document.body.dataset.engine = $('engine-mode').value;
$('physics-panel').hidden = $('engine-mode').value === 'excel';
if (rangeSource === 'profile' || rangeSource === 'unset') useSavedClubDistance();
showClubProfile();
refreshWindHistory();
calibrationUI=createAimCalibrationUI($,{onChange:render,onTiltCalibration:aimCalibration=>{
  const technical = $('technical');
  if (technical.textContent) technical.textContent = JSON.stringify({...JSON.parse(technical.textContent),aimCalibration},null,2);
},onUseContext:c=>{
  for(const [id,value]of [['club',c.club],['shot',c.shot],['ps',c.ps]]){
    if(![...$(id).options].some(o=>o.value===String(value)))throw Error('ตัวเลือกไม่รองรับ: '+id);
  }
  for(const [id,value]of [['club',c.club],['shot',c.shot],['ps',c.ps]]){
    $(id).value=value;$(id).dispatchEvent(new Event('change',{bubbles:true}));
  }
  for(const [id,value]of [['clubDistance',c.effectiveRange],['distance',c.distance],['height',c.height],['wind',c.wind],['angle',c.angle],['slope',c.slope],['actualSpin',c.spinRequest]]){
    $(id).value=value??'';$(id).dispatchEvent(new Event('input',{bubbles:true}));
  }
  $('spin').value='';
  $('lie').value=[...$('lie').options].some(o=>o.value===String(c.lie))?String(c.lie):'custom';$('lieValue').value=c.lie??'';
  $('resolution').value=[...$('resolution').options].some(o=>o.value===String(c.screenMultiplier))?String(c.screenMultiplier):'custom';$('screenMultiplier').value=c.screenMultiplier??'';
  render();
}});
render();

$('distance').addEventListener('change',()=>{
 $('paired').replaceChildren();for(const p of smart.pairs($('distance').value)){const button=document.createElement('button');button.type='button';button.textContent=`ใช้ความสูงคู่เดิม ${p.height}m`;button.onclick=()=>{$('height').value=p.height;manual.add('height');render();};$('paired').append(button);}
});
$('exportHistory').onclick=()=>{const a=document.createElement('a'),url=URL.createObjectURL(new Blob([smart.export()],{type:'application/json'}));a.href=url;a.download='pangyaxlab-v5-input-history.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
$('importHistory').onchange=async()=>{const file=$('importHistory').files[0];if(!file)return;try{smart.merge(await file.text());$('historyStatus').textContent='Merge สำเร็จ';}catch(e){$('historyStatus').textContent=e.message;}};

$('inputs').dataset.v5Ready = 'true';
if(typeof navigator!=='undefined'&&!navigator.connection?.saveData) {
  const prewarm=()=>void warmHudOcr().catch(()=>{});
  for(const id of ['photo','clipboard-image'])$(id).addEventListener('pointerdown',prewarm,{once:true});
  document.getElementById('clipboard-paste').addEventListener('paste',prewarm,{once:true});
}

