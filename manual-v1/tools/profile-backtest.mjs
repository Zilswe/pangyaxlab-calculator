import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { estimateAim } from '../estimated-aim.mjs';

const metricNames = ['percent', 'caliper', 'scaledCaliper', 'pb', 'pb4', 'lateralYards', 'aimDegrees', 'spin'];

function usable({ result, shot }) {
  return ['percent', 'caliper', 'pb', 'pb4'].every(key => Number.isFinite(result[key])) &&
    result.percent >= (shot.startsWith('toma') ? 80 : 15) && result.percent <= 100;
}

function metrics(result, distance) {
  const { lateralYards, aimDegrees } = estimateAim(result.pb, { distance });
  return { ...result, lateralYards, aimDegrees };
}

export function backtestProfiles(rows, rangeField) {
  const ranges = [...new Set(rows.map(row => row[rangeField]))].sort((a, b) => a - b);
  return ranges.map((range, index) => {
    const lower = ranges[index - 1];
    const upper = ranges[index + 1];
    const holdouts = rows.filter(row => row[rangeField] === range);
    const training = rows.filter(row => row[rangeField] !== range);
    const errors = [];
    let spinCompared = 0;
    let spinMatched = 0;

    if (lower !== undefined && upper !== undefined) {
      const weight = (range - lower) / (upper - lower);
      const blend = (a, b) => a + (b - a) * weight;
      for (const held of holdouts) {
        const neighbor = sourceRange => training.find(row => row[rangeField] === sourceRange &&
          row.side === held.side && row.inputs.every((value, i) => value === held.inputs[i]));
        const a = neighbor(lower);
        const b = neighbor(upper);
        if (!a || !b || ![held, a, b].every(usable)) continue;
        const estimate = {
          percent: blend(a.result.percent, b.result.percent),
          caliper: blend(a.result.caliper, b.result.caliper),
          scaledCaliper: blend(a.result.caliper / lower, b.result.caliper / upper) * range,
          pb: blend(a.result.pb, b.result.pb),
        };
        estimate.pb4 = estimate.pb / 4;
        const [distance] = held.inputs;
        const predicted = metrics(estimate, distance);
        const actual = metrics({ ...held.result, scaledCaliper: held.result.caliper }, distance);
        if (held.family === 'renewal' && held.shot.startsWith('dunk') &&
            [actual.spin, a.result.spin, b.result.spin].every(Number.isFinite)) {
          predicted.spin = blend(a.result.spin, b.result.spin);
        }
        errors.push(Object.fromEntries(metricNames.filter(key => Number.isFinite(predicted[key]))
          .map(key => [key, Math.abs(predicted[key] - actual[key])])));

        // A category is carried forward only when both training workbooks agree.
        if (Number.isFinite(actual.spin) && Number.isFinite(a.result.spin) && a.result.spin === b.result.spin) {
          spinCompared++;
          if (actual.spin === a.result.spin) spinMatched++;
        }
      }
    }

    const summary = {};
    for (const key of metricNames) {
      const values = errors.map(error => error[key]).filter(Number.isFinite);
      if (values.length) summary[key] = {
        mae: values.reduce((sum, value) => sum + value, 0) / values.length,
        max: Math.max(...values),
      };
    }
    return { range, lower, upper, compared: errors.length, total: holdouts.length, spinCompared, spinMatched, summary };
  });
}

export function runStudy(rows) {
  const cohorts = [
    ['legacy Dunk', row => row.family === 'legacy' && row.shot === 'dunk', 'normal'],
    ['legacy Tomahawk CC', row => row.family === 'legacy' && row.shot === 'toma' && row.normal !== 338, 'power'],
    ['legacy Tomahawk same +8y (includes different formula at 356y)',
      row => row.family === 'legacy' && row.shot === 'toma' && row.card === 8, 'power'],
    ['Renewal Dunk Sp20', row => row.family === 'renewal' && row.shot === 'dunk20', 'normal'],
    ['Renewal Dunk Sp30', row => row.family === 'renewal' && row.shot === 'dunk30', 'normal'],
    ['Renewal Tomahawk Sp7 +6y', row => row.family === 'renewal' && row.shot === 'toma7' && row.card === 6, 'power'],
    ['Renewal Tomahawk Sp7 +8y', row => row.family === 'renewal' && row.shot === 'toma7' && row.card === 8, 'power'],
  ];
  return Object.fromEntries(cohorts.map(([label, include, field]) => [label, backtestProfiles(rows.filter(include), field)]));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const data = JSON.parse(readFileSync(new URL('./profile-backtest-calc.json', import.meta.url)));
  console.log(JSON.stringify(runStudy(data), null, 2));
}
