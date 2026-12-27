// Normal Dunk adapted from SuperSS-Dev by Acrisio Fragoso Vieira Filho.
// MIT license. See LICENSE and the project README for the pinned source.
const RAD = Math.PI / 180;
const STEP = 0.02;
const MASS = 0.045926999;
const SCALE = 3.2;
const YARDS_PER_PB = 0.2167;

export const PROFILE = {
  character: 'Kooh', range: 257, power: 29, control: 32, accuracy: 16, spinStat: 10, curveStat: 4,
};
export const CASE_001 = {
  distance: 230.83, elevation: -3.10, wind: 4, angle: 205, ground: 100, slope: 0, spin: 0, curve: 0,
};

export function windVector(speed, angle) {
  return { x: -speed * Math.sin(angle * RAD), z: speed * Math.cos(angle * RAD) };
}

// SuperSS-Dev ClubInfo: spin lift, curve force, launch factor, loft, base range.
const WOODS = {
  '1W': [0.55, 1.61, 236, 10, 230],
  '2W': [0.50, 1.41, 204, 13, 210],
  '3W': [0.45, 1.26, 176, 16, 190],
};

export function simulate(input, fraction, aim = 0, record = false) {
  const wood = WOODS[input.club ?? '1W'];
  if (!wood) return null;
  const [spinLift, curveFactor, launchFactor, loftDegrees, baseRange] = wood;
  const targetHeight = input.elevation * 1.094 * SCALE;
  const longShot = input.distance >= 58;
  // Equivalent to Club.getPower/getPower2 with an inferred total equipment adjustment.
  const effectiveBonus = input.range - (baseRange + (input.power - 15) * 2);
  const launchPower = (1 + (effectiveBonus + (input.powerShot || 0) + (input.power - 15) * 2) * 1.5 / baseRange) * launchFactor;
  const spin = input.spin / 30;
  const curve = input.curve / 30;
  const yaw = aim - curve * 0.349065847694874;
  const loft = loftDegrees * RAD + (longShot ? 0 : spin * 0.0698131695389748);
  // For scalar slope the middle row of the line-ball rotation is (0, 1, 0).
  const adjustedCurve = curve + input.slope * 0.00875 * Math.cos(aim) * 0.5;
  const speed = launchPower * Math.sqrt(fraction) * Math.sqrt(input.ground * 0.01)
    * (1 + Math.abs(adjustedCurve) * 0.1);
  let vx = -Math.sin(yaw) * Math.cos(loft) * speed;
  let vy = Math.sin(loft) * speed;
  let vz = Math.cos(yaw) * Math.cos(loft) * speed;
  let spinRate = longShot ? (1.5 + (effectiveBonus / 2 + input.power - 15) / 170) * fraction ** 2 : 0;
  const curveForce = 0.75 * adjustedCurve * fraction * curveFactor;
  const wind = windVector(input.wind, input.angle);
  let x = 0;
  let y = 0;
  let z = 0;
  const path = record ? [{ x, y, z }] : undefined;

  for (let step = 1; step <= 3000; step++) {
    const horizontalSpeed = Math.hypot(vx, vz);
    const turn = horizontalSpeed ? curveForce / horizontalSpeed : 0;
    const drag = Math.hypot(vx, vy, vz) * 0.00008;
    const fx = -vz * turn + wind.x * STEP - vx * drag;
    const fy = -34.295295715332 * MASS + spinLift * 3 * spinRate - vy * drag;
    const fz = vx * turn + wind.z * STEP - vz * drag;
    vx += fx / MASS * STEP;
    vy += fy / MASS * STEP;
    vz += fz / MASS * STEP;
    if (longShot) spinRate -= (0.5 - spin * 0.1) * STEP;

    const nextY = y + vy * STEP;
    if (vy < 0 && nextY <= targetHeight) {
      if (y < targetHeight) return null;
      const finalStep = (targetHeight - y) / vy;
      const landing = { x: x + vx * finalStep, z: z + vz * finalStep, y: targetHeight };
      if (path) path.push(landing);
      return { ...landing, time: (step - 1) * STEP + finalStep, path };
    }
    x += vx * STEP;
    y = nextY;
    z += vz * STEP;
    if (path && step % 4 === 0) path.push({ x, y, z });
  }
  return null;
}

function align(input, fraction) {
  let aim = 0;
  for (let iteration = 0; iteration < 32; iteration++) {
    const landing = simulate(input, fraction, aim);
    if (!landing) return null;
    if (Math.abs(landing.x) < 0.0001 && landing.z > 0) return { ...landing, aim };
    aim += Math.atan2(landing.x, landing.z);
  }
  return null;
}

function search(input, limit = 100, start = 0) {
  const target = input.distance * SCALE;
  const full = align(input, 1);
  let lower = start / 100;
  let best;

  // Scan before bisecting so the solver can select the first bracket.
  for (let sample = start + 1; sample <= limit; sample++) {
    let upper = sample / 100;
    const endpoint = sample === 100 ? full : align(input, upper);
    if (!endpoint || endpoint.z < target - 0.00001) {
      lower = upper;
      continue;
    }
    best = { ...endpoint, fraction: upper };
    for (let iteration = 0; iteration < 36; iteration++) {
      const middle = (lower + upper) / 2;
      const trial = align(input, middle);
      if (trial && trial.z >= target) {
        best = { ...trial, fraction: middle };
        upper = middle;
      } else {
        lower = middle;
      }
    }
    if (Math.abs(best.z - target) <= 0.001) break;
    best = undefined;
    lower = sample / 100;
  }
  return { best, full };
}

export function solve(input) {
  const legal = search(input);
  const { full } = legal;
  const best = legal.best ?? search(input, 130, 100).best;
  const carry = full ? full.z / SCALE : null;
  if (!best) return { reachable: false, carry };

  const { aim, fraction, x, z } = best;
  // Same angle-to-PB convention as desvioByDegree in Smart Calculator.
  const aimYards = -Math.sin(aim) * input.distance / 1.5;
  const crosswind = -windVector(input.wind, input.angle).x;
  const calm = Math.abs(crosswind) > 1e-6 ? search({ ...input, wind: 0 }, 130).best : null;
  const hwi = calm ? (aimYards + Math.sin(calm.aim) * input.distance / 1.5) / crosswind : null;
  const landing = simulate(input, fraction, aim, true);
  return {
    reachable: Boolean(legal.best), carry, fraction, shotPower: (input.range + (input.powerShot || 0)) * fraction,
    aimDegrees: -aim / RAD, aimPB: aimYards / YARDS_PER_PB, hwi,
    miss: Math.hypot(x, z - input.distance * SCALE) / SCALE,
    path: landing.path,
  };
}

