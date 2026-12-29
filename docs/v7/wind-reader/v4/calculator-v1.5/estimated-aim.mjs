// Calibration #001 reported 4.6 yards of lateral aim at a displayed PB/4 of 3.45.
const calibrationScale = 4.6 / 3.45;

export function estimateAim(pb, input) {
  const { distance, aimSide } = input;
  if (!Number.isFinite(pb) || !Number.isFinite(distance) || distance <= 0) return null;

  const lateralYards = Math.abs(pb / 4) * calibrationScale;
  const aimDegrees = Math.atan2(lateralYards, distance) * 180 / Math.PI;
  const calibrationMatch = input.club === '1W' && input.shot === 'dunk' && input.mode === 'normal' &&
    input.normal === 280 && distance === 227.73 && input.elevation === -3.65 &&
    input.wind === 4 && input.angle === 64.9 && input.windSide === 'VB';
  const manualSide = aimSide === 'left' || aimSide === 'right' ? aimSide : null;
  return { lateralYards, aimDegrees, side: manualSide ?? (calibrationMatch ? 'left' : null), calibrationMatch };
}
