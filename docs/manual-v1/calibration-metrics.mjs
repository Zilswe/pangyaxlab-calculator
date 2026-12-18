export function gaugePowerPercent(yards, normal) {
  if (!Number.isFinite(yards) || !Number.isFinite(normal) || normal <= 0 || yards < 0 || yards > normal) return null;
  return yards / normal * 100;
}

export function compareGauge(predicted, measured, normal) {
  const predictedPercent = gaugePowerPercent(predicted, normal);
  const measuredPercent = gaugePowerPercent(measured, normal);
  if (predictedPercent === null || measuredPercent === null) return null;
  const caliperError = predicted - measured;
  return { predictedPercent, measuredPercent, caliperError, percentagePointError: caliperError / normal * 100 };
}
