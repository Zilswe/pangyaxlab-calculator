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

export async function studyExperimentalAim(loadWorkbook) {
  const workbooks = new Map();
  const loadOnce = name => {
    if (!workbooks.has(name)) workbooks.set(name, loadWorkbook(name));
    return workbooks.get(name);
  };
  const lateral = async shot => (await calculateExperimental(loadOnce, shot)).aim?.lateralYards;
  const angleShot = observations.find(shot => shot.id === '002');
  const [shots, candidates] = await Promise.all([
    Promise.all(observations.map(async shot => ({ ...shot, lateral: await lateral(shot) }))),
    Promise.all(shotTwoAngles.map(angle => lateral({ ...angleShot, angle }))),
  ]);
  return studyAngles(shots, candidates);
}
