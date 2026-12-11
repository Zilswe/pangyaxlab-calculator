import { compareGauge } from './calibration-metrics.mjs';
import { aimMethods, engineMethods, studyExperimentalAim, studySpecialAim } from './aim-calibration-study.mjs';
import { analyzeObservation, observations } from './calibration-observations.mjs';
import { calibrationReferences, closestAim, compareCalibration, reportedShots, sweepShotTwo } from './calibration-study.mjs';

const status = document.querySelector('#report-status');
const comparisons = document.querySelector('#shot-comparisons');
const sweep = document.querySelector('#sweep');

function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

function table(captionText, columns, rows) {
  const wrapper = element('div');
  wrapper.className = 'calibration-scroll';
  wrapper.tabIndex = 0;
  wrapper.setAttribute('role', 'region');
  wrapper.setAttribute('aria-label', captionText);
  const grid = element('table');
  const thead = element('thead');
  const head = element('tr');
  for (const label of columns) {
    const th = element('th', label);
    th.scope = 'col';
    head.append(th);
  }
  thead.append(head);
  const body = element('tbody');
  for (const values of rows) {
    const row = element('tr');
    for (const value of values) row.append(element('td', value));
    body.append(row);
  }
  grid.append(element('caption', captionText), thead, body);
  wrapper.append(grid);
  return wrapper;
}

const fixed = (value, digits) => Number.isFinite(value) ? value.toFixed(digits) : '—';
const signed = (value, digits) => (value > 0 ? '+' : '') + fixed(value, digits);
const comparisonHeaders = ['ข้อมูล', 'Power %', 'Caliper (y)', 'PB', 'PB/4', 'มุม Excel (°)',
  'Estimated Aim (°)', 'ระยะข้าง (y)', 'Spin', 'Δ Caliper (y)', 'Δ มุม (°)', 'Δ ระยะข้าง (y)'];

function comparisonRow(label, result) {
  if (result.error) return [label, result.error, ...Array(comparisonHeaders.length - 2).fill('—')];
  const { model, delta } = result;
  return [label, fixed(model.percent, 2), fixed(model.caliper, 2), fixed(model.pb, 4), fixed(model.pb4, 2),
    fixed(model.excelAim, 3), fixed(model.aimDegrees, 3), fixed(model.lateralYards, 3), fixed(model.spin, 0),
    signed(delta.caliper, 3), signed(delta.aimDegrees, 3), signed(delta.lateralYards, 3)];
}

function renderAimEvaluation(source, study) {
  const columns = ['แบบจำลอง', 'จำนวนช็อต', 'MAE ข้าง (y)', 'สูงสุดข้าง (y)', 'MAE มุม (°)', 'สูงสุดมุม (°)'];
  const each = callback => Object.entries(aimMethods).map(([key, label]) => callback(label, key));
  const nominal = each((label, key) => {
    const score = study.nominal?.[key];
    return [label, score?.folds.length ?? 0, fixed(score?.lateral.mae, 3), fixed(score?.lateral.max, 3),
      fixed(score?.angle.mae, 3), fixed(score?.angle.max, 3)];
  });
  const interval = values => values?.map(value => fixed(value, 3)).join('–') ?? '—';
  const sensitivity = each((label, key) => {
    const score = study.sensitivity[key];
    return [label, score?.count ?? 0, interval(score?.lateralMae), interval(score?.lateralMax),
      interval(score?.angleMae), interval(score?.angleMax)];
  });
  const details = element('details');
  const residuals = each((label, key) => [label, ...observations.map(shot => {
    const fold = study.nominal?.[key]?.folds.find(row => row.id === shot.id);
    return signed(fold?.lateralError, 3);
  })]);
  details.append(element('summary', `ดูผลคลาดเคลื่อนรายช็อต · ${source}`),
    table('ค่าคลาดเคลื่อนด้านข้าง (y) · ค่าทำนายลบค่าจริง', ['แบบจำลอง', ...observations.map(shot => shot.id)], residuals),
    table('ช่วงของคะแนนเมื่อกวาดมุม Shot 002 · คอลัมน์จำนวนคือจำนวนมุมที่ทดสอบ',
      ['แบบจำลอง', 'จำนวนมุม', ...columns.slice(2)], sensitivity));
  return [table(`${source} · Leave-One-Out ที่มุมลมตามรายงาน`, columns, nominal), details];
}

function renderEngineCards(study) {
  if (!study.engine) return [element('p', 'ข้อมูล Engine 285y ไม่ครบสำหรับประเมิน')];
  const corrected = new Map(study.engine.combined.folds.map(fold => [fold.id, fold]));
  return study.engine.original.folds.map(before => {
    const shot = observations.find(row => row.id === before.id);
    const after = corrected.get(before.id);
    const { actual } = before;
    const gauge = compareGauge(before.caliper, actual.caliper, shot.normal);
    const card = element('section');
    card.className = 'card';
    const list = element('dl');
    list.className = 'aim-metrics';
    const values = [
      ['ระยะเกจจริง', `${fixed(actual.caliper, 2)}y`],
      ['Power % เทียบสเกลเกจจริง', `${fixed(gauge?.measuredPercent, 2)}%`],
      ['Power % จาก Engine', `${fixed(before.percent, 2)}%`],
      ['Spin จาก Engine', before.spin],
      ['Caliper ก่อน → หลัง (y)', `${fixed(before.caliper, 3)} → ${fixed(after.caliper, 3)}`],
      ['Δ Caliper ก่อน → หลัง (y)', `${signed(gauge?.caliperError, 3)} → ${signed(after.caliperError, 3)}`],
      ['มุมก่อน → หลัง / จริง (°)', `${fixed(before.angle, 3)} → ${fixed(after.angle, 3)} / ${fixed(actual.aimDegrees, 2)}`],
      ['ข้างก่อน → หลัง / จริง (y)', `${fixed(before.lateral, 3)} → ${fixed(after.lateral, 3)} / ${fixed(actual.lateralYards, 1)}`],
    ];
    for (const [label, value] of values) {
      const pair = element('div');
      pair.append(element('dt', label), element('dd', value));
      list.append(pair);
    }
    card.append(element('h4', `Shot #${before.id} · Estimated`), list,
      element('p', `${shot.angle}° ${shot.windSide} · ${shot.angleSource} · ทิศเล็งจริง ${actual.direction ?? 'ไม่ได้ระบุ'}`));
    return card;
  });
}

function renderEngineEvaluation(study) {
  if (!study.engine) return [element('p', 'ข้อมูล Engine 285y ไม่ครบสำหรับประเมิน')];
  const metrics = score => [fixed(score?.mae, 3), fixed(score?.max, 3)];
  const rows = Object.entries(engineMethods).map(([key, { label }]) => {
    const score = study.engine[key];
    return [label, ...metrics(score?.caliper), ...metrics(score?.angle), ...metrics(score?.lateral), '—', '—'];
  });
  const combined = new Map(study.engine.combined?.folds.map(fold => [fold.id, fold]));
  const beforeAfter = study.engine.original.folds.map(before => {
    const after = combined.get(before.id);
    const { actual } = before;
    return [before.id, fixed(before.percent, 2), fixed(before.spin, 0),
      fixed(actual.caliper, 2), fixed(before.caliper, 3), fixed(after?.caliper, 3),
      fixed(actual.aimDegrees, 2), fixed(before.angle, 3), fixed(after?.angle, 3),
      fixed(actual.lateralYards, 1), fixed(before.lateral, 3), fixed(after?.lateral, 3)];
  });
  return [
    table('Engine V1.4 · คะแนน Leave-One-Shot-Out', ['แบบจำลอง', 'MAE Caliper (y)', 'สูงสุด Caliper (y)',
      'MAE มุม (°)', 'สูงสุดมุม (°)', 'MAE ข้าง (y)', 'สูงสุดข้าง (y)', 'MAE แรงตี (จุด %)', 'สูงสุดแรงตี (จุด %)'], rows),
    table('Engine 285y · ก่อนปรับ / หลังปรับแบบ Combined / ค่าจริง', [
      'Shot', 'แรงตี Engine (%)', 'Spin Engine',
      'Caliper จริง (y)', 'ก่อน (y)', 'หลัง (y)', 'มุมจริง (°)', 'ก่อน (°)', 'หลัง (°)',
      'ข้างจริง (y)', 'ก่อน (y)', 'หลัง (y)',
    ], beforeAfter),
  ];
}

async function render() {
  const books = await Promise.all(calibrationReferences.map(async reference => {
    const response = await fetch(`./${reference.workbook}.json`);
    if (!response.ok) throw new Error('Reference unavailable');
    return response.json();
  }));
  const shotRows = observations.map(shot => {
    const analysis = analyzeObservation(books[0], shot);
    const { actual } = shot;
    return [shot.id, `${shot.angle.toFixed(1)}° ${shot.windSide} · ลม ${shot.wind}`,
      `${shot.distance}y / ${shot.elevation.toFixed(2)}m`,
      actual.spin ?? '—', actual.direction ?? 'ไม่ได้ระบุ',
      fixed(actual.caliper, 2), fixed(actual.aimDegrees, 2), fixed(actual.lateralYards, 1),
      analysis?.referenceMatches ? 'ตรงตามการปัด' : 'ตรวจซ้ำ',
      signed(analysis?.delta.caliper, 3), signed(analysis?.delta.aimDegrees, 3), signed(analysis?.delta.lateralYards, 3),
      fixed(analysis?.multiplier, 3), signed(analysis?.offset, 3)];
  });
  document.querySelector('#calibration-observations').append(
    table('ค่าจริงเทียบ Special 280/+8 · Δ = ผลอ้างอิงลบค่าจริง',
      ['Shot', 'มุมและลม', 'ระยะ / สูง', 'Spin จริง', 'ทิศเล็งจริง', 'Caliper จริง (y)', 'มุมจริง (°)', 'ข้างจริง (y)',
        'Caliper/PB อ้างอิง', 'Δ Caliper (y)', 'Δ มุม (°)', 'Δ ข้าง (y)', 'ตัวคูณรายช็อต', 'Offset รายช็อต (y)'], shotRows),
    element('p', 'Shot 003 ใช้ข้อมูลที่ผู้เล่นรายงาน บางช่องในภาพถูกบัง จึงใช้ตรวจความสอดคล้องและไม่นำค่าปรับไปใช้โดยอัตโนมัติ'));
  const reference004 = observations.find(shot => shot.id === '004');
  const reported004 = reference004.reference;
  document.querySelector('#calibration-observations').append(element('p',
    `Shot 004 · หน้าปัด ${reference004.dial}° · Special ${reported004.normal}y แรงตี ${reported004.percent.toFixed(2)}% · PB ${reported004.pb.toFixed(3)} · PB/4 ที่ผู้ใช้รายงาน ${reported004.pb4} · Spin อ้างอิง ${reported004.spin} · Spin จริงยังไม่ยืนยัน · ${reference004.result}`));
  const sources = new Map(calibrationReferences.map((reference, index) => [reference.workbook, books[index]]));
  const experimentalStudy = await studyExperimentalAim(name => Promise.resolve(sources.get(name)));
  document.querySelector('#engine-shot-cards').append(...renderEngineCards(experimentalStudy));
  document.querySelector('#engine-calibration-results').append(...renderEngineEvaluation(experimentalStudy));
  document.querySelector('#aim-model-results').append(
    ...renderAimEvaluation('Special 280y', studySpecialAim(books[0])),
    ...renderAimEvaluation('Experimental 285y', experimentalStudy));
  for (const shot of reportedShots) {
    const block = element('section');
    block.className = 'card';
    const detail = `${shot.distance}y · ${shot.elevation.toFixed(2)}m · ลม ${shot.wind} · ${shot.angle}° ${shot.windSide}`;
    const actual = ['ผู้เล่นรายงาน · 285y', '—', fixed(shot.actual.caliper, 1), '—', '—', '—',
      fixed(shot.actual.aimDegrees, 2), fixed(shot.actual.lateralYards, 1), fixed(shot.actual.spin, 0), '—', '—', '—'];
    const rows = calibrationReferences.map((reference, i) =>
      comparisonRow(reference.name, compareCalibration(books[i], reference, shot)));
    block.append(element('h2', `Shot #${shot.id} · ${shot.result}`), element('p', detail),
      element('p', `มุมลม: ${shot.angleSource} · ทิศเล็งจริง: ${shot.actual.direction ?? 'ไม่ได้ระบุ'}`),
      table('Δ = ผลคำนวณลบค่าที่ผู้เล่นรายงาน', comparisonHeaders, [actual, ...rows]));
    comparisons.append(block);
  }

  const results = calibrationReferences.map((reference, i) => sweepShotTwo(books[i], reference));
  const control = document.querySelector('#sweep-control');
  const selected = document.querySelector('#sweep-selected');
  const selectedAngle = document.querySelector('#sweep-angle');
  const findings = document.querySelector('#sweep-findings');
  const all = document.querySelector('#sweep-all');
  const renderSelection = () => {
    const angle = control.valueAsNumber;
    selectedAngle.textContent = `${angle.toFixed(1)}°`;
    const index = Math.round(angle * 10) - 150;
    selected.replaceChildren(table(`ผลที่มุม ${angle.toFixed(1)}° VF`, comparisonHeaders,
      results.map((rows, i) => comparisonRow(calibrationReferences[i].name, rows[index]))));
  };
  for (const [i, rows] of results.entries()) {
    const closest = closestAim(rows, 0.35);
    const oldSuggestion = closestAim(rows, 0.49);
    if (closest && oldSuggestion) {
      findings.append(element('li', `${calibrationReferences[i].name} · Estimated Aim ใกล้ 0.35° ที่มุมลม ${closest.angle.toFixed(1)}° และใกล้ 0.49° ที่ ${oldSuggestion.angle.toFixed(1)}°`));
    }
    all.append(table(calibrationReferences[i].name, comparisonHeaders, rows.map(row =>
      comparisonRow(`${row.angle.toFixed(1)}°`, row))));
  }
  control.addEventListener('input', renderSelection);
  renderSelection();
  sweep.hidden = false;
  status.hidden = true;
}

render().catch(() => { status.textContent = 'เปิดรายงานไม่ได้ เพราะโหลดชุดอ้างอิง Excel ไม่สำเร็จ'; });
