export const neutralCalibration = Object.freeze({ multiplier: 1, offset: 0 });

export function calibrationKey(input, spin) {
  const { club, normal, power, powerBonus, card, shot, mode, windSide } = input;
  const range = mode === 'normal' ? normal : power;
  if (!Number.isFinite(range) || !Number.isFinite(spin) || !['VF', 'VB'].includes(windSide)) return null;
  const profile = mode === 'normal' ? [range] : [normal, powerBonus, card, range];
  if (!profile.every(Number.isFinite)) return null;
  return ['pangyaxlab.manual.calibration.v1', club, shot, mode, ...profile, spin, windSide].join(':');
}

function stepValid(value, scale) {
  return Number.isFinite(value) && Math.abs(value * scale - Math.round(value * scale)) < 1e-8;
}

function validAdjustments(value) {
  return value && value.multiplier >= 0 && stepValid(value.multiplier, 1000) && stepValid(value.offset, 20) &&
    (value.aimOffset === undefined || stepValid(value.aimOffset, 100)) &&
    (value.useAimOffset === undefined || typeof value.useAimOffset === 'boolean');
}

export function createCalibrationAdjustments(storage) {
  const edits = new Map();
  return {
    load(key) {
      if (edits.has(key)) return { ...edits.get(key) };
      try {
        const saved = key && JSON.parse(storage.getItem(key));
        if (validAdjustments(saved)) return saved;
      } catch {
        // Calibration continues with neutral values if storage is blocked.
      }
      return { ...neutralCalibration };
    },
    save(key, adjustment) {
      if (!key || !validAdjustments(adjustment)) return false;
      edits.set(key, { ...adjustment });
      try { storage.setItem(key, JSON.stringify(adjustment)); } catch { /* Keep it in memory. */ }
      return true;
    },
  };
}

export function applyCalibration(estimate, input, adjustment) {
  if (!validAdjustments(adjustment) || !estimate.aim) return null;
  const caliper = estimate.caliper + adjustment.offset;
  const aimOffset = adjustment.useAimOffset ? adjustment.aimOffset ?? 0 : 0;
  const lateralYards = Math.max(0, estimate.aim.lateralYards * adjustment.multiplier + aimOffset);
  if (!(caliper > 0 && caliper <= (input.mode === 'normal' ? input.normal : input.power)) ||
      !Number.isFinite(lateralYards)) return null;
  return { caliper, lateralYards, aimDegrees: Math.atan2(lateralYards, input.distance) * 180 / Math.PI };
}
