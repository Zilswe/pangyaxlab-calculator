import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { blendSameSpin } from '../universal-engine.mjs';
import { estimateAim } from '../estimated-aim.mjs';

const sameCase = (a, b) => a.side === b.side && a.inputs.every((value, index) => value === b.inputs[index]);
const usable = ({ result }) => ['percent', 'caliper', 'pb', 'spin'].every(key => Number.isFinite(result[key])) &&
  result.percent >= 15 && result.percent <= 100;

function predictionMetrics(result, distance, caliper = result.caliper) {
  const aim = estimateAim(result.pb, { distance });
  return { percent: result.percent, caliper, pb: result.pb, pb4: result.pb / 4,
    aim: aim.aimDegrees, lateral: aim.lateralYards };
}

export function runUniversalBacktest(rows) {
  const cohort = rows.filter(row => row.family === 'legacy' && row.shot === 'dunk' &&
    row.normal >= 280 && row.normal <= 320);
  const ranges = [...new Set(cohort.map(row => row.normal))].sort((a, b) => a - b);
  const methods = ['globalLinear', 'piecewise', 'scaledCaliper', 'percentCaliper'];
  const errors = Object.fromEntries(methods.map(method => [method, []]));
  const folds = [];
  for (const range of ranges) {
    const held = cohort.filter(row => row.normal === range);
    const training = cohort.filter(row => row.normal !== range);
    const lower = ranges.filter(value => value < range);
    const upper = ranges.filter(value => value > range);
    const fold = { range, total: held.length, bracketed: lower.length && upper.length ? held.length : 0,
      endpointAgreement: 0, spinMismatch: 0, compared: 0 };
    folds.push(fold);
    if (!fold.bracketed) continue;
    for (const row of held) {
      const point = sourceRange => {
        const entry = training.find(item => item.normal === sourceRange && sameCase(item, row));
        return entry && usable(entry) ? { ...entry.result, range: entry.normal } : null;
      };
      const predict = (a, b) => a && b && blendSameSpin(a, b, range);
      const local = predict(point(lower.at(-1)), point(upper[0]));
      const global = predict(point(lower[0]), point(upper.at(-1)));
      if (!local || !usable(row)) continue;
      fold.endpointAgreement++;
      if (local.spin !== row.result.spin) { fold.spinMismatch++; continue; }
      fold.compared++;
      const expected = predictionMetrics(row.result, row.inputs[0]);
      const predictions = {
        globalLinear: global?.spin === row.result.spin ? global : null,
        piecewise: local,
        scaledCaliper: local,
        percentCaliper: local,
      };
      for (const method of methods) {
        const prediction = predictions[method];
        if (!prediction) continue;
        const actual = predictionMetrics(prediction, row.inputs[0], prediction[method] ?? prediction.caliper);
        errors[method].push(Object.fromEntries(Object.keys(expected).map(key => [key, Math.abs(actual[key] - expected[key])])));
      }
    }
  }
  return { folds, methods: Object.fromEntries(Object.entries(errors).map(([method, cases]) => [method, {
    cases: cases.length,
    metrics: Object.fromEntries(Object.keys(cases[0] ?? {}).map(key => {
      const values = cases.map(row => row[key]);
      return [key, { mae: values.reduce((sum, n) => sum + n, 0) / values.length, max: Math.max(...values) }];
    })),
  }])) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const data = JSON.parse(readFileSync(new URL('./profile-backtest-calc.json', import.meta.url)));
  console.log(JSON.stringify(runUniversalBacktest(data), null, 2));
}
