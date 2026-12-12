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
