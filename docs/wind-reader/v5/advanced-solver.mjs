import {flightInput, solvePhysicsShot, TARGET_YARDS} from './physics-solver.mjs';
import {simulateAdvanced, SHOTS, WOODS} from './advanced-flight.mjs';
import {effectiveDistance} from './club-engine.mjs';
import {actualSpinLimit} from './shot-selection.mjs';

export function advancedInput(input) {
  if (!WOODS.includes(input.club) || !SHOTS.includes(input.shot) || ![0,1,2].includes(input.ps)) {
    return {status:'Unsupported', reason:'ไม่มีซอร์สอ้างอิงสำหรับ Club / Shot / PS ที่เลือก'};
  }
  if (input.ps > 0 && input.psBonus != null && input.psBonus !== [0,10,20][input.ps]) {
    return {status:'Unsupported', reason:'โบนัส PS ที่กำหนดต่างจากซอร์ส 10 / 20y · ยังไม่มีการแยกองค์ประกอบโบนัสเพื่อยืนยันอัตราหมุน'};
  }
  if (input.physicsSlope && !input.physicsSlopeConfirmed) {
    return {status:'Unsupported', reason:'ยืนยัน Slope ของ Simulator หลังเผื่อลมก่อนคำนวณ'};
  }
  const flight = flightInput({...input, shot:'dunk', ps:0});
  return flight.status ? flight : {...flight, shot:input.shot, ps:input.ps};
}

function sensitivity(flight, result) {
  const samples = [];
  const perturbations = [
    ['power',-0.001], ['power',0.001],
    ['aim',-0.01 * Math.PI / 180], ['aim',0.01 * Math.PI / 180],
    ['spin',-1], ['spin',1],
  ];
  for (const [axis, delta] of perturbations) {
    const power = result.power + (axis === 'power' ? delta : 0);
    const aim = result.aim + (axis === 'aim' ? delta : 0);
    const spin = result.spin + (axis === 'spin' ? delta : 0);
    if (power < 0 || power > 1 || spin < 0 || spin > flight.maxSpin) {
      samples.push({axis, delta, supported:false});
      continue;
    }
    const landing = simulateAdvanced({...flight, spin}, power, aim);
    samples.push({axis, delta, supported:Boolean(landing),
      miss:landing ? Math.hypot(landing.x / 3.2, landing.z / 3.2 - flight.distance) : null});
  }
  const valid = samples.filter(sample => sample.supported);
  return {samples, complete:valid.length === perturbations.length,
    worstMiss:valid.length ? Math.max(...valid.map(sample => sample.miss)) : null,
    perturbationMeaning:'Power ±0.1 percentage point, Aim ±0.01 geometric degree, Spin ±1; diagnostic choices, not measured player error'};
}

export function solveAdvanced(input, excel = {}) {
  const flight = advancedInput(input);
  if (flight.status) return flight;
  const options = {flight, simulate:simulateAdvanced, refineTransitions:true, method:'SuperSS-Dev ' + input.shot + ' PS' + input.ps};
  let result = solvePhysicsShot(input, excel, options);
  // A finer bracket grid is only a numerical fallback. No coefficients change.
  if (result.status === 'No solution' && result.best?.miss < 2) {
    const refined = solvePhysicsShot(input, excel, {...options, gridSteps:100});
    refined.evaluations += result.evaluations;
    result = refined;
  }
  if (result.status === 'No solution') {
    const d = result.diagnostics;
    result.failureCategory = result.evaluations >= 22000 ? 'iteration-limit'
      : !d?.crossings ? 'height-intersection'
      : !d?.aligned ? 'aim-convergence'
      : d.maxZ < input.distance ? 'power-upper-bound'
      : d.minZ > input.distance ? 'power-lower-bound'
      : 'unbracketed-or-convergence';
    result.reason += ' · ' + result.failureCategory + ' · สรุปจากช่วงที่ค้นหา ไม่ยืนยันว่าตีไม่ได้ในเกม';
  }
  if (result.status !== 'Experimental') return result;
  result.yError = result.landing.y - input.height * 1.094;
  result.reliability = 'source-parity / game-unverified';
  result.sensitivity = sensitivity({...flight, maxSpin:input.maxSpin ?? 21}, result);
  return result;
}

export function clubAlternatives(profiles, input) {
  const alternatives = [];
  for (const club of WOODS) {
    const profile = profiles[club];
    if (!profile) {
      alternatives.push({club, status:'Unsupported', reason:'ไม่มีโปรไฟล์ไม้ที่บันทึก'});
      continue;
    }
    for (const shot of SHOTS) for (const ps of [0,1,2]) {
      const range = effectiveDistance(profile, ps);
      alternatives.push({club, shot, ps, range, input:{...input, club, shot, ps, range,
        maxSpin:actualSpinLimit(profile), psBonus:[0,profile.ps1,profile.ps2][ps]}});
    }
  }
  return alternatives;
}

export function rankAlternatives(alternatives) {
  const eligible = row => row.result?.status === 'Experimental' && row.result.miss <= TARGET_YARDS;
  const compare = (a, b) => {
    if (eligible(a) !== eligible(b)) return eligible(a) ? -1 : 1;
    if (!eligible(a)) return 0;
    // All current families have the same source-only confidence. Prefer a
    // fully evaluated perturbation envelope, then its worst miss, then residual.
    const x = a.result.sensitivity, y = b.result.sensitivity;
    return Number(y.complete) - Number(x.complete) ||
      (x.worstMiss ?? Infinity) - (y.worstMiss ?? Infinity) || a.result.miss - b.result.miss;
  };
  return [...alternatives].sort(compare);
}

// Auto Spin compares integer solutions with the same perturbation envelope
// used for club ranking. The worker deadline bounds the full enumeration.
export function solveRobustShot(input, excel = {}) {
  const maxSpin = input.maxSpin ?? 21;
  if (input.spin != null || !Number.isInteger(maxSpin) || maxSpin < 0 || maxSpin > 21) {
    return solveAdvanced(input, excel);
  }
  const checked = advancedInput(input);
  if (checked.status) return checked;
  const candidates = [];
  for (let spin = 0; spin <= maxSpin; spin++) {
    candidates.push({result:solveAdvanced({...input, spin}, excel)});
  }
  const selected = rankAlternatives(candidates)[0].result;
  return {...selected, integerCandidates:candidates.length,
    totalCandidateEvaluations:candidates.reduce((sum, row) => sum + (row.result.evaluations ?? 0), 0)};
}
