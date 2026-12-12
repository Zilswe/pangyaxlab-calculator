import { realBaselines, validationCases } from './validation-fixtures.mjs';
import { validationReport, validationResult } from './validation-metrics.mjs';
import { validationRunner } from './validation-runner.mjs';

const byId = id => document.getElementById(id);
const cases = validationCases();
const byCase = new Map(cases.map(item => [item.id, item]));
const runButton = byId('run');
const exportButton = byId('export');
const progress = byId('progress');
const select = byId('fixture');
const fullImage = byId('full-image');
const overlay = byId('overlay');
const detail = byId('detail');
const runCase = validationRunner();
const inspectCase = validationRunner();
const names = { normal: 'ภาพปกติ', adverse: 'ภาพท้าทาย', control: 'ภาพที่ควรงดตอบ' };
const explanations = {
  HUD_RING: 'ไม่พบขอบวง', HUD_ARROW: 'พบวงแต่รูปทรงลูกศรไม่ชัด', HUD_AMBIGUOUS: 'ตำแหน่งกำกวม',
  ARROW_MASK: 'พิกเซลสีน้ำเงินไม่เพียงพอ', ARROW_AXIS: 'แยกแกนไม่ได้', ARROW_TIP: 'แยกหัวและท้ายไม่ได้',
  ARROW_QUALITY: 'คะแนนรูปทรงต่ำ', ARROW_CENTER: 'ไม่เห็นแกนลูกศรผ่านกลางวง',
  ARROW_FRAGMENT: 'รูปทรงขาดช่วงหรือมีชิ้นส่วนแยก', ARROW_DISAGREEMENT: 'แนวลูกศรจากวิธีประเมินต่างกัน', FALSE_ACCEPT: 'ระบบคืนมุมในภาพที่ควรงด',
  WRONG_LOCATION: 'กรอบที่เลือกคลาดจากวงเป้าหมาย', ANGLE_ERROR: 'คลาดเกิน 2°',
  PIPELINE_ERROR: 'ประมวลผลภาพไม่สำเร็จ',
};
let report;
let inspection = 0;

const degrees = n => n === null ? '—' : `${n.toFixed(2)}°`;
const rate = n => n === null ? '—' : `${(n * 100).toFixed(1)}%`;

function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

function table(headers, rows) {
  const grid = element('table');
  const header = grid.createTHead().insertRow();
  for (const value of headers) header.append(element('th', value));
  const body = grid.createTBody();
  for (const values of rows) {
    const row = body.insertRow();
    for (const value of values) row.append(element('td', value));
  }
  return grid;
}

for (const fixture of cases) {
  const option = element('option', fixture.id);
  option.value = fixture.id;
  select.append(option);
}
byId('real').append(table(['กรณี', 'V3 อ่าน', 'คะแนนเดิม', 'ลม', 'สถานะ'],
  realBaselines.map(item => [item.id, degrees(item.predicted), `${item.quality}/100`, `${item.wind}m`, 'Missing Fixtures'])));

async function inspect(id) {
  const revision = ++inspection;
  const fixture = byCase.get(id);
  detail.textContent = 'กำลังสร้างภาพตรวจสอบ';
  overlay.hidden = true;
  try {
    const row = await inspectCase(fixture, (image, result, crop) => {
      if (revision !== inspection) return;
      const scale = fullImage.width / fixture.width;
      fullImage.height = Math.round(fixture.height * scale);
      const ctx = fullImage.getContext('2d');
      ctx.drawImage(image, 0, 0, fullImage.width, fullImage.height);
      if (fixture.expected) {
        const { x, y, radius } = fixture.expected;
        ctx.strokeStyle = '#4dffb7';
        ctx.beginPath();
        ctx.arc(x * scale, y * scale, radius * scale, 0, 2 * Math.PI);
        ctx.stroke();
      }
      if (result.bounds) {
        const { x, y, size } = result.bounds;
        ctx.strokeStyle = '#ffeb42';
        ctx.strokeRect(x * scale, y * scale, size * scale, size * scale);
      }
      if (result.selected) {
        const target = overlay.getContext('2d');
        target.clearRect(0, 0, overlay.width, overlay.height);
        target.drawImage(crop, 0, 0);
        overlay.hidden = false;
      }
    });
    if (revision === inspection) {
      detail.textContent = `${id} · อ้างอิง ${degrees(row.actual)} · อ่าน ${degrees(row.prediction)} · Error ${degrees(row.error)} · ${explanations[row.reason] ?? 'ผ่าน'}`;
    }
  } catch (error) {
    if (revision === inspection) detail.textContent = `ตรวจภาพไม่ได้ · ${error.message}`;
  }
}

function plotErrors(rows) {
  const canvas = byId('chart');
  const ctx = canvas.getContext('2d');
  const left = 45, right = canvas.width - 28, top = 12, bottom = canvas.height - 26;
  const data = rows.filter(row => row.error !== null);
  const max = Math.max(2, ...data.map(row => row.error));
  const x = angle => left + angle / 360 * (right - left);
  const y = error => bottom - Math.log1p(error) / Math.log1p(max) * (bottom - top);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = '13px system-ui';
  for (const value of [0, 1, 2, 5, 15, 45, 90, 180].filter(value => value <= max)) {
    ctx.fillStyle = '#ced5e3';
    ctx.fillText(`${value}°`, 4, y(value) + 4);
    ctx.fillStyle = '#354963';
    ctx.fillRect(left, y(value), right - left, 1);
  }
  ctx.fillStyle = '#ced5e3';
  for (const angle of [0, 90, 180, 270, 360]) ctx.fillText(`${angle}°`, x(angle) - 8, canvas.height - 6);
  for (const row of data) {
    ctx.fillStyle = row.group === 'normal' ? '#6bc6ff' : '#ffb669';
    ctx.beginPath();
    ctx.arc(x(row.actual), y(row.error), 3, 0, 2 * Math.PI);
    ctx.fill();
  }
}

const headers = ['ชุด', 'ภาพ', 'ผ่าน / ไม่ผ่าน', 'Auto Locate', 'อ่านลูกศรถูกวง', 'งดตอบ', 'คลาดเกิน 5°',
  'MAE', 'Median', 'P95', 'สูงสุด', 'กลับหัว', 'False Detection'];
const resultRow = (name, n) => [name, n.total, `${n.passed} / ${n.failed}`, rate(n.locateRate),
  rate(n.detectionRate), n.withheld, n.severeErrors, degrees(n.mae), degrees(n.median),
  degrees(n.p95), degrees(n.max), `${n.reversals} (${rate(n.reversalRate)})`,
  `${n.falseAccepts + n.wrongLocations} (${rate(n.falseDetectionRate)})`];

function showReport() {
  const { rows, groups, variations, qualityBands, occlusion, meetsNormalTarget } = report;
  const failed = rows.filter(row => !row.passed);
  byId('totals').textContent = `${rows.length} ภาพ · ผ่าน ${rows.length - failed.length} · ไม่ผ่าน ${failed.length} · ภาพปกติ${meetsNormalTarget ? 'ผ่าน' : 'ยังไม่ผ่าน'}เกณฑ์รวม`;
  byId('occlusion').textContent = `Bonus ${occlusion.total} ภาพ · งดตอบ ${occlusion.withheld} · คลาดเกิน 5° ${occlusion.severeErrors} · Error สูงสุด ${degrees(occlusion.max)}`;
  byId('groups').replaceChildren(table(headers, Object.entries(groups).map(([id, n]) => resultRow(names[id], n))));
  byId('severe').replaceChildren(...rows.filter(row => row.severe).map(row =>
    element('li', `${row.id} · ${degrees(row.error)}`)));
  byId('severe-empty').hidden = rows.some(row => row.severe);
  byId('scores').replaceChildren(table(['คะแนน', 'ภาพที่วัด Error ได้', 'MAE', 'Median', 'P95', 'สูงสุด', 'กลับหัว', 'False Detection'],
    qualityBands.map(n => [`${n.low}–${n.high}`, n.measured, degrees(n.mae), degrees(n.median),
      degrees(n.p95), degrees(n.max), n.reversals, n.falseAccepts + n.wrongLocations])));
  byId('variations').replaceChildren(table(headers, Object.entries(variations)
    .filter(([name]) => name !== 'standard').map(([name, n]) => resultRow(name, n))));
  byId('failures').replaceChildren(...failed.map(row => {
    const button = element('button', `${row.id} · ${explanations[row.reason] ?? 'ไม่ผ่าน'} · ${degrees(row.error)}`);
    button.type = 'button';
    button.addEventListener('click', () => {
      select.value = row.id;
      inspect(row.id);
      select.scrollIntoView({ block: 'center' });
    });
    return button;
  }));
  plotErrors(rows);
  byId('summary').hidden = false;
  exportButton.disabled = false;
}

select.addEventListener('change', () => inspect(select.value));
runButton.addEventListener('click', async () => {
  runButton.disabled = true;
  exportButton.disabled = true;
  progress.dataset.state = 'running';
  const rows = [];
  for (const fixture of cases) {
    progress.textContent = `กำลังทดสอบ ${rows.length + 1} / ${cases.length}`;
    await new Promise(resolve => setTimeout(resolve, 0));
    try {
      rows.push(await runCase(fixture));
    } catch (error) {
      rows.push({ ...validationResult(fixture, { reason: 'PIPELINE_ERROR' }), passed: false, pipelineError: error.message });
    }
  }
  report = validationReport(rows);
  showReport();
  runButton.disabled = false;
  progress.dataset.state = 'complete';
  progress.textContent = `ทดสอบครบ ${rows.length} ภาพ`;
});

exportButton.addEventListener('click', () => {
  const payload = JSON.stringify({ version: '3.2', browser: navigator.userAgent,
    ...report, realBaselines: realBaselines.map(row => ({ ...row, status: 'Missing Fixtures', groundTruth: null })),
  }, null, 2);
  const url = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
  const link = element('a');
  link.href = url;
  link.download = 'wind-reader-v3.2-validation.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
const initialCase = new URLSearchParams(location.search).get('case');
if (byCase.has(initialCase)) select.value = initialCase;
inspect(select.value);
