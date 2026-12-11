import { calculateExperimental } from './universal-engine.mjs';
import { applyCalibration, calibrationKey, createCalibrationAdjustments } from './calibration-adjustments.mjs';
import { formatPB4 } from './result-format.mjs';
import { gaugePowerPercent } from './calibration-metrics.mjs';

export function attachExperimental(panel, loadWorkbook) {
  const toggle = panel.querySelector('#experimental-toggle');
  const content = panel.querySelector('#experimental-content');
  const status = panel.querySelector('#experimental-status');
  const result = panel.querySelector('#experimental-result');
  const beforeSide = panel.querySelector('#experimental-before-side');
  const metrics = Object.fromEntries(['power', 'caliper', 'gauge-power', 'before-aim', 'lateral', 'spin', 'pb', 'sources']
    .map(key => [key, panel.querySelector(`#experimental-${key}`)]));
  const controls = panel.querySelector('#calibration-controls');
  const scope = panel.querySelector('#calibration-scope');
  const pending = panel.querySelector('#calibration-result');
  const multiplier = panel.querySelector('#aim-multiplier');
  const offset = panel.querySelector('#caliper-offset');
  const aimOffset = panel.querySelector('#aim-offset');
  const aimOffsetToggle = panel.querySelector('#aim-offset-toggle');
  const aimOffsetField = panel.querySelector('#aim-offset-field');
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
    if (!currentEstimate) return;
    const useAimOffset = aimOffsetToggle.checked;
    aimOffsetField.hidden = !useAimOffset;
    aimOffset.disabled = !useAimOffset;
    const adjustment = { multiplier: multiplier.valueAsNumber, offset: offset.valueAsNumber, useAimOffset,
      aimOffset: useAimOffset ? aimOffset.valueAsNumber : store.load(currentKey).aimOffset ?? 0 };
    if (save) store.save(currentKey, adjustment);
    const adjusted = applyCalibration(currentEstimate, currentInput, adjustment);
    const sideLabel = { left: 'ซ้าย', right: 'ขวา' }[side.value] ?? 'ยังไม่ได้เลือกทิศ';
    beforeSide.textContent = currentEstimate.aim.lateralYards === 0 ? 'ตรงพิน' : sideLabel;
    if (!adjusted) {
      pending.textContent = 'ตรวจค่าปรับและ Caliper หลังปรับให้อยู่ในช่วงระยะไม้';
      return;
    }
    const direction = adjusted.lateralYards === 0 ? 'ตรงพิน' : sideLabel;
    pending.textContent = `Caliper ${adjusted.caliper.toFixed(2)}y · เล็ง ${adjusted.aimDegrees.toFixed(2)}° ${direction} · ระยะข้าง ${adjusted.lateralYards.toFixed(2)}y`;
  }

  multiplier.addEventListener('input', () => renderAdjustment(true));
  offset.addEventListener('input', () => renderAdjustment(true));
  aimOffset.addEventListener('input', () => renderAdjustment(true));
  aimOffsetToggle.addEventListener('input', () => {
    if (!Number.isFinite(aimOffset.valueAsNumber)) aimOffset.value = (store.load(currentKey).aimOffset ?? 0).toFixed(2);
    renderAdjustment(true);
  });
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
    currentEstimate = null;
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
    const normalPercent = gaugePowerPercent(estimate.caliper, input.normal);
    metrics.power.textContent = `${estimate.percent.toFixed(2)}%`;
    metrics.caliper.textContent = `${estimate.caliper.toFixed(2)}y`;
    metrics['gauge-power'].textContent = normalPercent === null ? '—' : `${normalPercent.toFixed(2)}%`;
    metrics['before-aim'].textContent = `${aim.aimDegrees.toFixed(2)}°`;
    metrics.lateral.textContent = `${aim.lateralYards.toFixed(2)}y`;
    metrics.spin.textContent = estimate.spin;
    metrics.pb.textContent = `${formatPB4(estimate.pb)} · ${estimate.pb.toFixed(3)}`;
    metrics.sources.textContent = `ชุดอ้างอิง ${estimate.anchors.map(anchor => anchor.label).join(' / ')}`;
    const key = calibrationKey(input, estimate.spin);
    if (key !== currentKey) {
      const saved = store.load(key);
      multiplier.value = saved.multiplier.toFixed(3);
      offset.value = saved.offset.toFixed(2);
      aimOffset.value = (saved.aimOffset ?? 0).toFixed(2);
      aimOffsetToggle.checked = saved.useAimOffset === true;
      side.value = '';
    }
    currentKey = key;
    currentInput = input;
    currentEstimate = estimate;
    scope.textContent = `${input.club} ${input.normal}y · Dunk Normal · Spin ${estimate.spin} · ${input.windSide}`;
    renderAdjustment();
  };
}
