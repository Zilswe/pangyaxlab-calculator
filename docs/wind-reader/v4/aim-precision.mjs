import { angularError } from '../calibration.mjs';

export function aimStep(value, direction) {
  if (!Number.isFinite(value) || value < 0 || value > 180 || ![-1, 1].includes(direction)) return null;
  // Round-trip the edited input's decimal precision. Calculation outputs remain untouched.
  const text = String(value);
  const [mantissa, exponent = '0'] = text.split('e');
  const decimals = Math.max(2, (mantissa.split('.')[1]?.length ?? 0) - Number(exponent));
  return Number(Math.max(0, Math.min(180, value + direction / 100)).toFixed(Math.min(decimals, 100)));
}

export function lateralFromAim(distance, degrees) {
  if (!Number.isFinite(distance) || distance <= 0 || !Number.isFinite(degrees) || degrees < 0 || degrees >= 90) return null;
  return distance * Math.tan(degrees * Math.PI / 180);
}

export function compareWindImages(a, b) {
  if (a?.status !== 'Returned Angle' || b?.status !== 'Returned Angle') return null;
  return angularError(a.currentAngle, b.currentAngle);
}
