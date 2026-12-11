import { calculateExperimental } from './universal-engine.mjs';
import { applyCalibration, calibrationKey, createCalibrationAdjustments } from './calibration-adjustments.mjs';
import { formatPB4 } from './result-format.mjs';

export function attachExperimental(panel, loadWorkbook) {
  const toggle = panel.querySelector('#experimental-toggle');
  const content = panel.querySelector('#experimental-content');
  const status = panel.querySelector('#experimental-status');
  const result = panel.querySelector('#experimental-result');
  const controls = panel.querySelector('#calibration-controls');
  const scope = panel.querySelector('#calibration-scope');
  const pending = panel.querySelector('#calibration-result');
  const multiplier = panel.querySelector('#aim-multiplier');
  const offset = panel.querySelector('#caliper-offset');
  const side = panel.querySelector('#experimental-aim-side');
  const store = createCalibrationAdjustments({
    getItem: key => window.localStorage.getItem(key),
    setItem: (key, value) => window.localStorage.setItem(key, value),
  });
  let revision = 0;
  let currentInput;
  let currentEstimate;
  let currentKey;

  function renderAdjustment(save = false) {
    const adjustment = { multiplier: multiplier.valueAsNumber, offset: offset.valueAsNumber };
    if (save) store.save(currentKey, adjustment);
    if (!currentEstimate) return;
    const adjusted = applyCalibration(currentEstimate, currentInput, adjustment);
    if (!adjusted) {
      pending.textContent = 'ตรวจค่าปรับและ Caliper หลังปรับให้อยู่ในช่วงระยะไม้';
      return;
    }
    const direction = adjusted.lateralYards === 0 ? 'ตรงพิน' : { left: 'ซ้าย', right: 'ขวา' }[side.value] ?? 'ยังไม่ได้เลือกทิศ';
    pending.textContent = `Caliper ${adjusted.caliper.toFixed(2)}y · เล็ง ${adjusted.aimDegrees.toFixed(2)}° ${direction} · ระยะข้าง ${adjusted.lateralYards.toFixed(2)}y`;
  }

  multiplier.addEventListener('input', () => renderAdjustment(true));
  offset.addEventListener('input', () => renderAdjustment(true));
  side.addEventListener('input', () => renderAdjustment());

  return async (input, available, complete) => {
    const run = ++revision;
    panel.hidden = !available;
    content.hidden = !toggle.checked;
    if (!available || !toggle.checked) {
      currentEstimate = null;
      currentKey = null;
      return;
    }
    if (!complete) {
      status.textContent = 'กรอกข้อมูลให้ครบและตรวจช่วงมุม Excel';
      currentEstimate = null;
      currentKey = null;
      result.hidden = true;
      controls.hidden = true;
      return;
    }
    const estimate = await calculateExperimental(loadWorkbook, input);
    if (run !== revision) return;
    result.hidden = Boolean(estimate.error);
    controls.hidden = Boolean(estimate.error);
    if (estimate.error) {
      status.textContent = estimate.error;
      currentEstimate = null;
      currentKey = null;
      return;
    }
    status.textContent = estimate.anchors.length > 1
      ? 'Estimated · ประมาณระหว่างสองโปรไฟล์ที่ให้ Spin ตรงกัน'
      : 'Estimated · ผลจากตารางระยะตรงในโหมดทดลอง';
    const { aim } = estimate;
    result.textContent = [
      `ก่อนปรับ · แรงตี ${estimate.percent.toFixed(2)}% · Caliper ${estimate.caliper.toFixed(2)}y`,
      `PB/4 ${formatPB4(estimate.pb)} · PB ${estimate.pb.toFixed(3)} · Spin ${estimate.spin}`,
      `เล็ง ${aim.aimDegrees.toFixed(2)}° · ระยะข้าง ${aim.lateralYards.toFixed(2)}y`,
      `ชุดอ้างอิง ${estimate.anchors.map(anchor => anchor.label).join(' / ')}`,
    ].join('\n');
    const key = calibrationKey(input, estimate.spin);
    if (key !== currentKey) {
      const saved = store.load(key);
      multiplier.value = saved.multiplier.toFixed(3);
      offset.value = saved.offset.toFixed(2);
      side.value = '';
    }
    currentKey = key;
    currentInput = input;
    currentEstimate = estimate;
    scope.textContent = `${input.club} ${input.normal}y · Dunk Normal · Spin ${estimate.spin} · ${input.windSide}`;
    renderAdjustment();
  };
}
