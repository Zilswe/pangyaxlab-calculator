// Reported measurements. The detailed shot is not an invented per-hole log.
export const sample006 = {
  aggregate: { club: '1W', normal: 289, made: 18, attempts: 18, usedManualAim: true },
  reference: {
    course: 'Blue Lagoon', hole: 2, club: '1W', normal: 289, distance: 224.42, elevation: -3.41, wind: 4,
    imageAngle: 279.4, angle: 80.6, windSide: 'VF',
    calculated: { caliper: 256.14, spin: 11, pb: 13.518, aim: 1.15 },
    actual: { caliper: 256.1, spin: 11, aim: null, aimRange: { min: 1.12, max: 1.15, side: 'right' } },
    observation: 'ผู้เล่นรายงานว่า 1.15° เข้าชิดขอบขวาของหลุม',
  },
};

export const sample007 = {
  aggregate: { club: '1W', normal: 289, made: 18, attempts: 18 },
  reference: {
    course: 'Blue Lagoon', hole: 2, club: '1W', normal: 289, distance: 227.73, elevation: -3.65, wind: 7,
    imageAngle: 354.8, angle: 5.2, windSide: 'VF',
    actual: { caliper: 255.3, spin: 10, aim: null, aimRange: { min: 0.16, max: 0.18, side: 'right' } },
    reportedPredictions: [
      { range: 286, source: 'Ultimate 286/+6', caliper: 254.22, spin: 11, aim: 0.19 },
      { range: 302, source: 'My_ChoppeR 302/+8', caliper: 256.70, spin: 10, aim: 0.17 },
    ],
  },
};

export const sample008 = {
  baseline: '9038fe0885c5',
  aggregate: { club: '1W', normal: 291, made: 30, attempts: 30 },
  reference: {
    course: 'Ice Spa', hole: 2, club: '1W', normal: 291, distance: 239.41, elevation: -7.55, wind: 4,
    shot: 'dunk', mode: 'normal', imageAngle: 209, angle: 29, windSide: 'VB',
    actual: { caliper: 271.4, power: 93.2646, spin: 10, aim: 0.55, side: 'right', lateral: 2.3 },
    reportedPrediction: { range: 302, source: 'My_ChoppeR 302/+8', caliper: 272.64, power: 93.69, spin: 10,
      pb: 7.522, aim: 0.60, side: null, lateral: 2.51 },
    reportedMiss: { aim: 0.60 },
  },
};

export const sample009 = {
  baseline: '9038fe0885c5',
  aggregate: { club: '1W', normal: 291, made: 50, attempts: 50 },
  reference: {
    course: 'Blue Lagoon', hole: 2, club: '1W', normal: 291, distance: 230.83, elevation: -3.10, wind: 1,
    shot: 'dunk', mode: 'normal', imageAngle: 159.1, angle: 20.9, windSide: 'VB',
    actual: { caliper: 263.6, power: null, spin: null, assumedSpin: 11, aim: 0.10, side: 'left', lateral: 0.4 },
    reportedPrediction: { source: 'Ultimate 286/+6 / My_ChoppeR 302/+8', caliper: 263.63, power: 90.66, spin: 11,
      pb: 1.297, pb4: 0.32, aim: 0.11, side: null, lateral: 0.43 },
  },
};

export function compareReportedShot(actual, predicted) {
  return Object.fromEntries(['caliper', 'power', 'spin', 'aim', 'lateral'].map(metric =>
    [metric, Number.isFinite(actual[metric]) && Number.isFinite(predicted[metric])
      ? actual[metric] - predicted[metric] : null]));
}

export function compareFieldPredictions(actual, candidates) {
  const { min, max, side } = actual.aimRange;
  return candidates.map(candidate => {
    const aim = candidate.aim.aimDegrees;
    const delta = actual.caliper - candidate.caliper;
    return {
      ...candidate,
      caliperError: Math.abs(delta),
      caliperOffset: delta,
      aimError: Math.max(min - aim, aim - max, 0),
      spinMatch: candidate.spin === actual.spin,
      direction: candidate.aim.side == null ? 'unknown' : candidate.aim.side === side ? 'match' : 'mismatch',
    };
  });
}

export function proposeFieldCalibration(rows) {
  const eligible = rows.filter(row => row.spinMatch && row.aimError === 0 && row.direction !== 'mismatch');
  if (eligible.length !== 1) return null;
  const chosen = eligible[0];
  return { source: chosen.source, spin: chosen.spin, caliperOffset: chosen.caliperOffset, aimOffset: null, conditions: 1 };
}
