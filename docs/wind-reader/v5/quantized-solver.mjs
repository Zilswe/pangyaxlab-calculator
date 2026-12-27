import {advancedInput} from './advanced-solver.mjs';
import {simulateAdvanced} from './advanced-flight.mjs';
import {TARGET_YARDS} from './physics-solver.mjs';

const RAD = Math.PI / 180;

// These are display/entry hypotheses. Live game increments remain unverified.
export const DISPLAY_GRIDS = [
  {id:'caliper-card', control:'caliper', step:0.1, aimStep:0.0001},
  {id:'power-card', control:'percent', step:0.01, aimStep:0.0001},
  {id:'caliper-hud', control:'caliper', step:0.1, aimStep:0.01},
  {id:'power-hud', control:'percent', step:0.01, aimStep:0.01},
];

export function quantizedOptions(input, root) {
  const flight = advancedInput(input);
  const maxSpin = input.maxSpin ?? 21;
  if (flight.status || root?.status !== 'Experimental' ||
      !Number.isInteger(root.spin) || root.spin < 0 || root.spin > Math.min(21,maxSpin) ||
      (input.spin != null && input.spin !== root.spin) ||
      ![root.power,root.aimDegrees].every(Number.isFinite)) return [];

  const replay = (power, aimDegrees) => {
    if (power < 0 || power > 1) return null;
    const landing = simulateAdvanced({...flight,spin:root.spin},power,-aimDegrees*RAD);
    if (!landing) return null;
    const xError = landing.x/3.2;
    const zError = landing.z/3.2 - flight.distance;
    return {spin:root.spin,power,percent:100*power,caliper:flight.range*power,aimDegrees,
      aimYards:Math.cos(aimDegrees*RAD)>1e-8 ? flight.distance*Math.tan(aimDegrees*RAD) : null,
      xError,zError,miss:Math.hypot(xError,zError),time:landing.time};
  };

  return DISPLAY_GRIDS.map(grid => {
    // Caliper and percentage are alternative entry channels for the same
    // launch fraction. Never round both independently and replay as one shot.
    const scale = grid.control === 'caliper' ? flight.range : 100;
    const center = Math.round(root.power*scale/grid.step);
    const aimCenter = Math.round(root.aimDegrees/grid.aimStep);
    const baseline = replay(center*grid.step/scale,aimCenter*grid.aimStep);
    let best = baseline;
    let evaluations = 1;
    const consider = (power, degrees) => {
      evaluations++;
      const trial = replay(power,degrees);
      if (trial && (!best || trial.miss < best.miss - 1e-12)) best = trial;
      return trial;
    };

    for (let offset=-4; offset<=4; offset++) {
      const power = (center+offset)*grid.step/scale;
      if (power < 0 || power > 1) continue;
      let aim = root.aimDegrees;
      // Re-align at each grid Power. Evaluate both neighbours around the
      // resulting geometric Aim. Keep the naively rounded pair as a fallback.
      for (let iteration=0; iteration<3; iteration++) {
        const current = replay(power,aim);
        const adjacent = replay(power,aim+0.01);
        evaluations += 2;
        if (!current || !adjacent) break;
        const derivative = (adjacent.xError-current.xError)/0.01;
        if (Math.abs(derivative)<1e-8) break;
        const correction = current.xError/derivative;
        if (Math.abs(correction)>1) break;
        aim -= correction;
        if (Math.abs(correction)<0.000001) break;
      }
      const nearest = Math.round(aim/grid.aimStep);
      for (let delta=-1; delta<=1; delta++) consider(power,(nearest+delta)*grid.aimStep);
    }
    return {grid,spin:root.spin,status:best?.miss<=TARGET_YARDS ? 'Experimental' : 'No local solution',
      baseline,best,evaluations};
  });
}
