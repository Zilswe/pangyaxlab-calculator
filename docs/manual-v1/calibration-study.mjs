import { calculate } from './calculator.mjs';
import { estimateAim } from './estimated-aim.mjs';

export const reportedShots = [
  { id: '001', distance: 230.83, elevation: -3.10, wind: 4, angle: 34.4, windSide: 'VB',
    angleSource: 'ค่าที่กรอก · ความเชื่อมั่นปานกลาง', result: 'Hole-in-One',
    actual: { caliper: 264.5, aimDegrees: 0.68, lateralYards: 2.7, direction: 'ซ้าย' } },
  { id: '002', distance: 227.73, elevation: -3.65, wind: 4, angle: 25, windSide: 'VF',
    angleSource: 'ประมาณจากภาพ · ความเชื่อมั่นต่ำ', result: 'Hole-in-One 3 ครั้งติดต่อกัน',
    actual: { caliper: 256, aimDegrees: 0.35, lateralYards: 1.4, spin: 11 } },
];

export const calibrationReferences = [
  { name: 'Special 280y', workbook: '280-8', normal: 280, power: 298, card: 8 },
  { name: 'Ultimate 286y', workbook: '286-6', normal: 286, power: 302, card: 6 },
];

export function compareCalibration(cells, reference, shot, angle = shot.angle) {
  const input = { club: '1W', shot: 'dunk', mode: 'normal',
    normal: reference.normal, power: reference.power, card: reference.card,
    distance: shot.distance, elevation: shot.elevation, wind: shot.wind,
    angle, windSide: shot.windSide };
  const result = calculate(cells, input);
  if (result.error) return { angle, error: result.error };
  const aim = estimateAim(result.pb, input);
  const model = {
    caliper: result.power, aimDegrees: aim.aimDegrees, lateralYards: aim.lateralYards,
    percent: result.percent, pb: result.pb, pb4: result.pb / 4, spin: result.spin, excelAim: result.aim,
  };
  const delta = Object.fromEntries(['caliper', 'aimDegrees', 'lateralYards']
    .map(key => [key, model[key] - shot.actual[key]]));
  return { angle, model, delta };
}

export const shotTwoAngles = Array.from({ length: 151 }, (_, index) => (150 + index) / 10);

export function sweepShotTwo(cells, reference) {
  return shotTwoAngles.map(angle => compareCalibration(cells, reference, reportedShots[1], angle));
}

export function closestAim(rows, degrees, metric = 'aimDegrees') {
  return rows.reduce((best, row) => {
    const predicted = row.model?.[metric];
    if (!Number.isFinite(predicted)) return best;
    return !best || Math.abs(predicted - degrees) < Math.abs(best.model[metric] - degrees) ? row : best;
  }, null);
}
