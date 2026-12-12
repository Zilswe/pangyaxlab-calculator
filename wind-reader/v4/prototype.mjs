import { createRealAnalyzer } from '../real-regression.mjs';
import { angularError } from '../calibration.mjs';
import { formatPB4 } from './calculator-v1.5/result-format.mjs';
import { compareShots, hypotheticalWind, manualWind } from './integration.mjs';

const byId = id => document.getElementById(id);
const form = byId('shot');
const file = byId('photo');
const photoStatus = byId('photo-status');
const preview = byId('photo-preview');
const resultStatus = byId('result-status');
const handedness = byId('handedness');
const meaning = byId('meaning');
const workbooks = new Map();
let reading = null;
let revision = 0;
let photoRevision = 0;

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
  hypotheticalWind(reading, { handedness: handedness.value, meaning: meaning.value })];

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
}

file.addEventListener('change', async () => {
  const image = file.files[0];
  if (!image) return;
  file.value = '';
  const current = ++photoRevision;
  // Clear the prior angle before any decoding so neither calculation path can reuse it.
  reading = null;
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

for (const input of [handedness, meaning]) input.addEventListener('change', invalidate);
form.addEventListener('input', () => {
  const showPower = form.elements.shot.value === 'toma';
  byId('power-fields').hidden = !showPower;
  for (const key of ['powerBonus', 'card']) form.elements[key].disabled = !showPower;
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

form.addEventListener('submit', async event => {
  event.preventDefault();
  const current = ++revision;
  const [manual, screenshot] = currentWinds();
  const values = {
    club: form.elements.club.value, shot: form.elements.shot.value,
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
});
