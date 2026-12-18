import { workbookFor } from './calculator-v1.5/calculator.mjs';
import { estimatePlan } from './calculator-v1.5/universal-engine.mjs';

export function normalProfile({ club, normal, mode }) {
  if (!club || !Number.isSafeInteger(normal) || normal <= 0 || mode !== 'normal') return null;
  const shot = { club, normal, mode, shot: 'dunk' };
  const workbook = workbookFor(shot);
  if (workbook) return { type: 'Excel-verified', source: workbook };
  const plan = estimatePlan(shot);
  if (plan.error) return null;
  return { type: 'Experimental', source: plan.anchors.map(anchor => anchor.range + 'y').join(' / ') };
}

export function normalMismatch(normal, detectedNormal, detectedMode) {
  return detectedMode === 'normal' && Number.isFinite(normal) && Number.isFinite(detectedNormal) &&
    normal !== detectedNormal;
}

export function beyondNominalRange(distance, normal) {
  return Number.isFinite(distance) && Number.isFinite(normal) && normal > 0 && distance > normal;
}

export function engineRangeWarning(error) {
  return typeof error === 'string' && /นอกช่วง|ช่วงทดลอง/.test(error);
}
