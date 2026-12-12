import { angularError } from './calibration.mjs';

export const thresholds = Object.freeze({ locateRate: .99, mae: 1, p95: 2, reversals: 0, caseError: 2 });
const ratio = (n, d) => d ? n / d : null;
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;

export function validationResult(fixture, detection) {
  const { expected, id, group, variation, width, height } = fixture;
  const { prediction = null, score = null, bounds, reason } = detection;
  const { x, y, size } = bounds ?? {};
  const located = Boolean(expected && detection.selected && Math.hypot(
    x + size / 2 - expected.x, y + size / 2 - expected.y,
  ) <= expected.radius * .35 && size >= expected.radius * 1.6 && size <= expected.radius * 2.9);
  const error = angularError(prediction, expected?.angle);
  const reversal = error !== null && error > 90;
  const falseDetection = prediction !== null && (!expected || !located);
  const passed = expected ? located && error !== null && error <= thresholds.caseError : prediction === null;
  return { id, group, variation, width, height, actual: expected?.angle ?? null, prediction, score, error,
    located, reversal, falseDetection, passed, bounds: bounds ?? null,
    reason: reason ?? (!expected && falseDetection ? 'FALSE_ACCEPT' :
      expected && !located ? 'WRONG_LOCATION' : error > thresholds.caseError ? 'ANGLE_ERROR' : null) };
}

export function summarize(rows) {
  const positive = rows.filter(row => row.actual !== null);
  const controls = rows.length - positive.length;
  const located = positive.filter(row => row.located).length;
  const detected = positive.filter(row => row.located && row.prediction !== null).length;
  const errors = positive.map(row => row.error).filter(error => error !== null).sort((a, b) => a - b);
  const reversals = positive.filter(row => row.reversal).length;
  const falseAccepts = rows.filter(row => row.falseDetection && row.actual === null).length;
  const wrongLocations = positive.filter(row => row.falseDetection).length;
  const passed = rows.filter(row => row.passed).length;
  const half = Math.floor(errors.length / 2);
  return {
    total: rows.length, positive: positive.length, controls, passed, failed: rows.length - passed,
    located, locateRate: ratio(located, positive.length),
    detected, detectionRate: ratio(detected, positive.length),
    measured: errors.length, abstained: positive.length - errors.length,
    mae: errors.length ? mean(errors) : null,
    median: errors.length ? (errors[half] + errors[Math.floor((errors.length - 1) / 2)]) / 2 : null,
    p95: errors.length ? errors[Math.ceil(errors.length * .95) - 1] : null,
    max: errors.at(-1) ?? null,
    reversals, reversalRate: ratio(reversals, errors.length),
    falseAccepts, falseAcceptRate: ratio(falseAccepts, controls),
    wrongLocations, falseDetectionRate: ratio(falseAccepts + wrongLocations, rows.length),
  };
}

export function validationReport(rows) {
  const groups = Object.fromEntries(['normal', 'adverse', 'control'].map(group =>
    [group, summarize(rows.filter(row => row.group === group))]));
  const variations = Object.fromEntries([...new Set(rows.map(row => row.variation))].map(variation =>
    [variation, summarize(rows.filter(row => row.variation === variation))]));
  const qualityBands = [[0, 59], [60, 79], [80, 89], [90, 94], [95, 100]].map(([low, high]) => ({
    low, high,
    ...summarize(rows.filter(row => row.prediction !== null && row.score >= low && row.score <= high)),
  }));
  const n = groups.normal;
  const meetsNormalTarget = n.locateRate >= thresholds.locateRate && n.measured > 0 && n.mae <= thresholds.mae &&
    n.p95 <= thresholds.p95 && n.reversals === thresholds.reversals;
  return { groups, variations, qualityBands, meetsNormalTarget, rows };
}
