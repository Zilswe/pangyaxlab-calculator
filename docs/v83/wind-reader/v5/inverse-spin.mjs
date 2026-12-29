// The top 1W Dunk s11 band exposes spin as a phase of the workbook's
// already-solved power. A root of this equation is not a landing solution.
const steps = 360;
const tolerance = 1e-9;

export function invertSpinPhase({ power, gain, group, powerFloor }, requested) {
  const phase = gain === 0 ? null : (group - requested) / gain;
  if (phase === null) {
    return { requested, rootCount:requested === group ? 'continuous' : 0,
      powerResidual:requested === group ? 0 : null, nearestPower:requested === group ? power : null };
  }
  if (phase < 0 || phase >= 1) return { requested, rootCount:0, powerResidual:null, nearestPower:null };
  const roots = [];
  for (let tick = 0; tick <= steps; tick++) {
    const candidate = (tick - phase) * 100 / steps;
    if (candidate > powerFloor && candidate <= 100) roots.push(candidate);
  }
  const nearestPower = roots.reduce((nearest,candidate) => nearest === null ||
    Math.abs(candidate-power) < Math.abs(nearest-power) ? candidate : nearest, null);
  if (nearestPower === null) return { requested, rootCount:0, powerResidual:null, nearestPower:null };
  const ticks = -steps * nearestPower / 100;
  const residualPhase = Math.abs(ticks-Math.round(ticks)) < tolerance ? 0 : ticks-Math.floor(ticks);
  return { requested, rootCount:roots.length, nearestPower, powerResidual:nearestPower-power,
    spinResidual:group-gain*residualPhase-requested };
}

// Enumerate native solutions, with no mutation of the reference outputs.
// Auto chooses the integer closest to the original Excel recommendation.
export function solveWorkbookSpin(baseline, rows, requested, maxSpin = 30) {
  const supported = rows.filter(row => row.status === 'Unverified' && Number.isInteger(row.playableSpin) && row.playableSpin<=maxSpin);
  const options = supported.map(({model,spinGroup,playableSpin}) => ({model,spinGroup,spin:playableSpin}));
  const target = requested ?? baseline.spin;
  const eligible = requested === undefined ? supported : supported.filter(row => row.playableSpin === requested);
  const chosen = eligible.reduce((best,row) => !best ||
    Math.abs(row.playableSpin-target) < Math.abs(best.playableSpin-target) ? row : best, null);
  const spinSolver = {status:chosen ? 'native' : 'unsupported', requested:requested ?? null,
    excelSpin:baseline.spin ?? null, maxSpin, options,
    selected:chosen?.playableSpin ?? null, spinResidual:chosen ? 0 : null };
  if (!chosen && baseline.spinEquation) {
    const neighbors = requested === undefined
      ? [...new Set([Math.floor(baseline.spin),Math.ceil(baseline.spin)])]
      : [requested];
    spinSolver.phaseChecks = neighbors.map(spin => invertSpinPhase(baseline.spinEquation,spin));
  }
  if (chosen) return {...chosen,spinSolver};
  if (baseline.status === 'Unsupported') return {...baseline,spinSolver};
  return requested === undefined ? {...baseline,playableSpin:null,spinSolver}
    : {status:'Unsupported', reason:'ไม่มีสูตร Excel ตรงเงื่อนไขที่ให้ Spin จำนวนเต็มที่เลือก', spinSolver};
}
