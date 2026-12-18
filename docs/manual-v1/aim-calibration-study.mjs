import { analyzeObservation, observations } from './calibration-observations.mjs';
import { calibrationReferences, shotTwoAngles, sweepShotTwo } from './calibration-study.mjs';
import { calculateExperimental } from './universal-engine.mjs';

export const aimMethods = {
  original: 'สูตรเดิม',
  multiplier: 'Aim Multiplier',
  offset: 'Aim Offset',
  affine: 'Aim Multiplier + Offset',
};

const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
const magnitude = (value, distance) => Math.atan2(value, distance) * 180 / Math.PI;
const groupKey = shot => [shot.club, shot.shot, shot.mode, shot.normal,
  ...(shot.mode === 'power' ? [shot.power, shot.powerBonus, shot.card] : [])].join(':');

function fit(method, training) {
  if (method === 'original') return { multiplier: 1, offset: 0 };
  const meanX = mean(training.map(row => row.lateral));
  const meanY = mean(training.map(row => row.actual.lateralYards));
  if (method === 'offset') return { multiplier: 1, offset: meanY - meanX };
  const centered = method === 'affine';
  const x = row => row.lateral - (centered ? meanX : 0);
  const y = row => row.actual.lateralYards - (centered ? meanY : 0);
  const denominator = training.reduce((sum, row) => sum + x(row) ** 2, 0);
  if (denominator === 0) return null;
  const multiplier = training.reduce((sum, row) => sum + x(row) * y(row), 0) / denominator;
  return { multiplier, offset: centered ? meanY - multiplier * meanX : 0 };
}

const summarize = values => ({ mae: mean(values.map(Math.abs)), max: Math.max(...values.map(Math.abs)) });

export function evaluateAimModels(rows) {
  // Report-only fitting. Do not pool club ranges or install coefficients in the calculator.
  if (rows.length < 3 || rows.some(row => !Number.isFinite(row.lateral) || row.lateral < 0 ||
      groupKey(row) !== groupKey(rows[0])) || new Set(rows.map(row => row.id)).size !== rows.length) return null;

  return Object.fromEntries(Object.keys(aimMethods).map(method => {
    const folds = rows.map((held, index) => {
      const training = rows.filter((_, rowIndex) => rowIndex !== index);
      const parameters = fit(method, training);
      if (!parameters) return null;
      const lateral = Math.max(0, parameters.multiplier * held.lateral + parameters.offset);
      const angle = magnitude(lateral, held.distance);
      return { id: held.id, parameters, lateral, angle,
        lateralError: lateral - held.actual.lateralYards, angleError: angle - held.actual.aimDegrees };
    });
    if (folds.some(fold => !fold)) return [method, null];
    return [method, { folds, lateral: summarize(folds.map(fold => fold.lateralError)),
      angle: summarize(folds.map(fold => fold.angleError)) }];
  }));
}

function studyAngles(shots, candidates) {
  const nominal = evaluateAimModels(shots);
  const scenarioRuns = candidates.flatMap(lateral => {
    if (!Number.isFinite(lateral)) return [];
    const scores = evaluateAimModels(shots.map(shot => shot.id === '002' ? { ...shot, lateral } : shot));
    return scores ? [scores] : [];
  });
  const band = values => [Math.min(...values), Math.max(...values)];
  const sensitivity = Object.fromEntries(Object.keys(aimMethods).map(method => {
    const results = scenarioRuns.map(run => run[method]).filter(Boolean);
    return [method, results.length ? { count: results.length,
      lateralMae: band(results.map(result => result.lateral.mae)),
      lateralMax: band(results.map(result => result.lateral.max)),
      angleMae: band(results.map(result => result.angle.mae)),
      angleMax: band(results.map(result => result.angle.max)) } : null];
  }));
  return { nominal, sensitivity, scenarioCount: scenarioRuns.length };
}

export function studySpecialAim(special) {
  const shots = observations.map(shot => ({
    ...shot, lateral: analyzeObservation(special, shot)?.model.lateralYards,
  }));
  return studyAngles(shots, sweepShotTwo(special, calibrationReferences[0]).map(row => row.model?.lateralYards));
}

export const engineMethods = {
  original: { aim: 'original', adjustCaliper: false, label: 'Baseline Engine V1.4' },
  multiplier: { aim: 'multiplier', adjustCaliper: false, label: 'Aim Multiplier' },
  offset: { aim: 'offset', adjustCaliper: false, label: 'Aim Offset' },
  caliper: { aim: 'original', adjustCaliper: true, label: 'Caliper Offset' },
  combined: { aim: 'offset', adjustCaliper: true, label: 'Combined · Aim Offset + Caliper Offset' },
};

function evaluateEngine(rows, aimScores) {
  if (!aimScores || rows.some(row => !Number.isFinite(row.caliper) || !Number.isFinite(row.actual.caliper))) return null;
  const caliperOffsets = rows.map((_, index) => mean(rows.filter((_, i) => i !== index)
    .map(row => row.actual.caliper - row.caliper)));
  return Object.fromEntries(Object.entries(engineMethods).map(([key, { aim, adjustCaliper }]) => {
    const aimScore = aimScores[aim];
    if (!aimScore) return [key, null];
    const folds = aimScore.folds.map((fold, index) => {
      const row = rows[index];
      const offset = adjustCaliper ? caliperOffsets[index] : 0;
      const caliper = row.caliper + offset;
      return {
        ...fold, caliper, caliperOffset: offset, caliperError: caliper - row.actual.caliper,
        percent: row.percent, spin: row.spin, actual: row.actual,
      };
    });
    return [key, { folds, lateral: aimScore.lateral, angle: aimScore.angle,
      caliper: summarize(folds.map(fold => fold.caliperError)) }];
  }));
}

export async function studyExperimentalAim(loadWorkbook) {
  const workbooks = new Map();
  const loadOnce = name => {
    if (!workbooks.has(name)) workbooks.set(name, loadWorkbook(name));
    return workbooks.get(name);
  };
  const estimate = shot => calculateExperimental(loadOnce, shot);
  const angleShot = observations.find(shot => shot.id === '002');
  const [shots, candidates] = await Promise.all([
    Promise.all(observations.map(async shot => {
      const result = await estimate(shot);
      return { ...shot, lateral: result.aim?.lateralYards, caliper: result.caliper, percent: result.percent, spin: result.spin };
    })),
    Promise.all(shotTwoAngles.map(async angle => (await estimate({ ...angleShot, angle })).aim?.lateralYards)),
  ]);
  const study = studyAngles(shots, candidates);
  return { ...study, engine: evaluateEngine(shots, study.nominal) };
}
