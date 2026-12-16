// The workbook has already used the actual elevation. Apply the experimental
// offset to its final Caliper only, and leave the whole baseline result intact.
export function negativeHeightCalibration(result, elevation, enabled) {
  if (!enabled || result?.error || !Number.isFinite(result?.caliper) ||
      !Number.isFinite(elevation) || elevation >= 0) return null;
  const correction = elevation * 0.0528;
  const adjusted = result.caliper + correction;
  if (adjusted <= 0) return null;
  return { original: result.caliper, correction, adjusted };
}
