import { baselineDimensions, createRealAnalyzer, describeRealResult, realBaselines, realReport } from './real-regression.mjs';

const byId = id => document.getElementById(id);
const upload = byId('real-files');
const progress = byId('real-progress');
const exportButton = byId('real-export');
const results = byId('real-results');
const analyze = createRealAnalyzer();
const cards = [];
const reasons = {
  HUD_RING: 'ไม่พบขอบวงลม', HUD_ARROW: 'พบขอบวง แต่ลูกศรไม่ชัด', HUD_AMBIGUOUS: 'มีหลายตำแหน่งใกล้เคียง',
  ARROW_CENTER: 'หลักฐานลูกศรไม่พาดผ่านกลางวง', ARROW_FRAGMENT: 'ลูกศรขาดช่วงหรือมีชิ้นส่วนแยก',
  ARROW_DISAGREEMENT: 'แนวที่ได้จากแต่ละวิธีประเมินต่างกัน', ARROW_AXIS: 'แยกแกนไม่ได้',
  ARROW_MASK: 'พิกเซลลูกศรไม่เพียงพอ', ARROW_TIP: 'แยกหัวและท้ายไม่ได้', ARROW_QUALITY: 'หลักฐานรูปทรงไม่พอ',
  IMAGE_DECODE: 'เปิดไฟล์ไม่ได้ ลองใช้ PNG หรือ JPEG', EMPTY_FILE: 'ไฟล์ว่าง',
};

function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

const formatAngle = value => value === null ? '—' : `${value.toFixed(1)}°`;
const currentRows = () => cards.map(card => describeRealResult(card.image, card.caseSelect.value, {
  angle: card.refAngle.validity.badInput ? '' : card.refAngle.value,
  source: card.source.value,
  independent: card.confirm.checked,
}));

function refreshBaselines(rows) {
  const table = element('table');
  const header = table.createTHead().insertRow();
  for (const text of ['กรณี', 'Previous Angle', 'คะแนนเดิม', 'ลม', 'ไฟล์อ้างอิง']) header.append(element('th', text));
  const body = table.createTBody();
  for (const baseline of realBaselines) {
    const matched = rows.find(row => row.caseId === baseline.id);
    const row = body.insertRow();
    const cells = [baseline.id, formatAngle(baseline.angle), `${baseline.score}/100`, `${baseline.wind}m`,
      matched ? `ผู้ใช้จับคู่ · ${matched.detectionStatus}` : 'Missing Fixtures'];
    if (baseline.note) cells[0] += ` · ${baseline.note}`;
    for (const value of cells) row.append(element('td', value));
  }
  byId('real').replaceChildren(table);
}

function refresh() {
  const rows = currentRows();
  refreshBaselines(rows);
  const assigned = new Set(rows.map(row => row.caseId).filter(Boolean));
  for (const [index, card] of cards.entries()) {
    const data = rows[index];
    for (const option of card.caseSelect.options) {
      option.disabled = assigned.has(option.value) && option.value !== card.caseSelect.value;
    }
    const { width, height, crop, head, tail } = data;
    const pairs = [
      ['Detection Status', data.detectionStatus],
      ['Auto Locate', data.autoLocate],
      ['ขนาดไฟล์', width && height ? `${width} × ${height}` : '—'],
      ['Crop (px)', crop ? `X=${crop.x}, Y=${crop.y}, ${crop.size} × ${crop.size}` : '—'],
      ['หัว / ท้าย (px)', head && tail
        ? `(${head.x.toFixed(1)}, ${head.y.toFixed(1)}) / (${tail.x.toFixed(1)}, ${tail.y.toFixed(1)})` : '—'],
      ['Previous Angle', formatAngle(data.previousAngle)],
      ['Current Angle', formatAngle(data.currentAngle)],
      ['Regression Difference', formatAngle(data.regressionDifference)],
      ['Detection Quality Score', data.detectionQualityScore === null ? '—' : `${data.detectionQualityScore}/100`],
      ['Ground Truth Status', data.groundTruthStatus === 'Verified' ? 'Verified · ผู้ใช้ยืนยันแหล่งอิสระ' : 'Unverified'],
    ];
    if (data.groundTruth) {
      pairs.push(['Ground Truth', formatAngle(data.groundTruth.angle)], ['Angular Error', formatAngle(data.angularError)]);
    }
    card.metrics.replaceChildren(...pairs.map(([label, value]) => {
      const pair = element('div');
      pair.append(element('dt', label), element('dd', value));
      return pair;
    }));
    const status = data.detectionStatus === 'Abstained' ? 'Unable to determine angle' :
      data.detectionStatus === 'Failed' ? 'ประมวลผลภาพไม่สำเร็จ' : '';
    card.note.textContent = data.reason ? `${status} · [${data.reason}] ${reasons[data.reason] ?? ''}` : '';
    card.warning.textContent = data.baselineDimensionsMatch === false
      ? `ความละเอียดต่างจากต้นฉบับที่รายงาน ${baselineDimensions.width} × ${baselineDimensions.height}`
      : '';
  }
}

function field(text, control) {
  const label = element('label', text);
  label.append(control);
  return label;
}

function figure(url, caption) {
  const node = element('figure');
  const image = element('img');
  image.src = url;
  image.alt = caption;
  node.append(image, element('figcaption', caption));
  return node;
}

function addCard(image) {
  const card = element('article');
  card.className = 'real-card';
  const caseSelect = element('select');
  caseSelect.append(new Option('ไม่จับคู่กับรายงานเดิม', ''));
  for (const baseline of realBaselines) caseSelect.append(new Option(baseline.id, baseline.id));
  const metrics = element('dl');
  metrics.className = 'real-metrics';
  const note = element('p');
  const warning = element('p');
  const previews = element('div');
  previews.className = 'real-images';
  if (image.thumb) previews.append(figure(image.thumb, 'ภาพย่อ · กรอบเหลืองคือพื้นที่ครอปที่พบ'));
  if (image.crop) previews.append(figure(image.crop, image.status === 'Returned Angle'
    ? 'ภาพครอป · หัวสีเหลือง ท้ายสีส้ม' : 'ภาพครอป · ไม่มี Overlay ทิศลูกศร'));

  const reference = element('details');
  reference.append(element('summary', 'เพิ่มมุมอ้างอิงอิสระ'));
  const refAngle = Object.assign(element('input'), { type: 'number', min: '0', max: '360', step: 'any', inputMode: 'decimal' });
  const source = Object.assign(element('input'), { type: 'text', placeholder: 'วิธีวัดหรือแหล่งอ้างอิง' });
  const confirm = Object.assign(element('input'), { type: 'checkbox' });
  reference.append(field('มุมบนภาพ (°)', refAngle), field('แหล่งอ้างอิง', source),
    field('ยืนยันว่าเป็นมุมอิสระของภาพนี้และใช้แกนเดียวกัน ', confirm));

  card.append(element('h3', image.filename), field('จับคู่กับภาพในรายงานเดิม', caseSelect), warning, note, previews, metrics, reference);
  results.append(card);
  cards.push({ image, caseSelect, refAngle, source, confirm, metrics, note, warning });
  caseSelect.addEventListener('change', refresh);
  reference.addEventListener('input', refresh);
}

upload.addEventListener('change', async () => {
  const files = [...upload.files];
  upload.value = '';
  upload.disabled = exportButton.disabled = true;
  for (const [index, file] of files.entries()) {
    progress.textContent = `กำลังตรวจภาพ ${index + 1}/${files.length}`;
    addCard(await analyze(file));
    refresh();
  }
  progress.textContent = `ประมวลผล ${cards.length} ไฟล์`;
  upload.disabled = false;
  exportButton.disabled = !cards.length;
});

exportButton.addEventListener('click', () => {
  const report = realReport(currentRows());
  const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = element('a');
  link.href = url;
  link.download = 'wind-reader-v3.3-real-regression.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
refresh();
