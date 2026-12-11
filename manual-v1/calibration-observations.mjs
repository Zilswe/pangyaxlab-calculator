import { calibrationReferences, compareCalibration, reportedShots } from './calibration-study.mjs';

const profile = { club: '1W', normal: 285, power: 303, powerBonus: 10, card: 8, shot: 'dunk', mode: 'normal' };

export const observations = [
  { ...profile, ...reportedShots[0], reference: { caliper: 264.44, pb: 9.009 } },
  { ...profile, ...reportedShots[1], angle: 23.3, reference: { caliper: 255.89, pb: 5.836 } },
  { ...profile, id: '003', distance: 230.83, elevation: -3.10, wind: 7, angle: 82.8, windSide: 'VB',
    angleSource: 'ค่าที่รายงาน · ข้อมูลบางช่องในภาพถูกบัง', result: 'Hole-in-One',
    reference: { caliper: 262.11, pb: 27.214 },
    actual: { caliper: 262.9, aimDegrees: 2.12, lateralYards: 8.5, direction: 'ขวา' } },
];

export function analyzeObservation(special, observation) {
  const { model, delta } = compareCalibration(special, calibrationReferences[0], observation);
  if (!model) return null;
  return {
    model, delta,
    referenceMatches: Number(model.caliper.toFixed(2)) === observation.reference.caliper &&
      Number(model.pb.toFixed(3)) === observation.reference.pb,
    lateralFromAim: observation.distance * Math.tan(observation.actual.aimDegrees * Math.PI / 180),
    multiplier: observation.actual.lateralYards / model.lateralYards,
    offset: observation.actual.caliper - model.caliper,
  };
}
