import {simulate} from '../../physics.mjs';

const SCALE = 3.2;
const RAD = Math.PI / 180;
export const TARGET_YARDS = 0.02;
const WOODS = new Set(['1W', '2W', '3W']);
const PIN_TOLERANCE = 0.005;
export const AIM_LATERAL_TOLERANCE_YARDS = 0.001;
const AIM_TOLERANCE = AIM_LATERAL_TOLERANCE_YARDS;
const MAX_AIM_ITERATIONS = 12;
const MAX_BISECTIONS = 24;
const POWER_GRID_STEPS = 20;
const MAX_EVALUATIONS = 22000;
const between = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const unsupported = reason => ({status: 'Unsupported', reason});

export function flightInput(input) {
  if (!WOODS.has(input.club) || input.shot !== 'dunk' || input.ps !== 0) {
    return unsupported('รองรับเฉพาะ Dunk Normal ของ 1W / 2W / 3W');
  }
  for (const [label, value, min, max] of [
    ['ระยะไม้', input.range, Number.MIN_VALUE, Infinity],
    ['ระยะหลุม', input.distance, Number.MIN_VALUE, Infinity],
    ['ความสูง', input.height, -80, 20], ['แรงลม', input.wind, 0, 9],
    ['มุมลม', input.angle, 0, 360], ['Lie', input.lie, 75, 100],
  ]) {
    if (!between(value, min, max)) return unsupported(label + ' อยู่นอกขอบเขตแบบจำลองหรือยังไม่ได้กรอก');
  }
  if (input.physicsSlope == null && input.slope !== 0) {
    return unsupported('ยังไม่มีการแปลง Slope Excel เป็นสเกล Simulator · กรอก Slope ของ Simulator แยก');
  }
  if (input.physicsSlope != null && !Number.isFinite(input.physicsSlope)) return unsupported('Slope ของ Simulator ไม่ถูกต้อง');

  // For Normal woods both source power equations depend only on total range
  // adjustment. A neutral slot + inferred equipment bonus is algebraically
  // equivalent. The live game's power/range mapping remains unverified.
  return {
    club: input.club, range: input.range, power: 15, distance: input.distance,
    elevation: input.height, wind: input.wind,
    // V5 dial +90 means wind toward the right; the source dial +90 means left.
    angle: (360 - input.angle) % 360, ground: input.lie,
    slope: input.physicsSlope ?? 0, curve: 0,
  };
}

export function solvePhysicsShot(input, excel = {}, options = {}) {
  const runFlight = options.simulate ?? simulate;
  const flight = options.flight ?? flightInput(input);
  if (flight.status) return flight;
  const maxSpin = input.maxSpin ?? 21;
  if (!Number.isInteger(maxSpin) || maxSpin < 0 || maxSpin > 21 ||
      (input.spin != null && (!Number.isInteger(input.spin) || !between(input.spin, 0, maxSpin)))) {
    return unsupported('Actual Spin ต้องเป็นจำนวนเต็มในช่วง 0 ถึง Max Spin (ไม่เกิน 21)');
  }

  const seedPower = between(excel.percent, 0, 100) ? excel.percent / 100 : null;
  const seedSpin = Number.isFinite(excel.spin) ? excel.spin : 0;
  const spins = input.spin == null
    ? Array.from({length: maxSpin + 1}, (_, spin) => spin)
    : [input.spin];
  spins.sort((a, b) => Math.abs(a - seedSpin) - Math.abs(b - seedSpin) || a - b);
  const powers = Array.from({length: (options.gridSteps ?? POWER_GRID_STEPS) + 1}, (_, i) => i / (options.gridSteps ?? POWER_GRID_STEPS));
  if (seedPower != null && !powers.includes(seedPower)) powers.push(seedPower);
  powers.sort((a, b) => a - b);

  let evaluations = 0;
  let crossings = 0;
  let aligned = 0;
  let brackets = 0;
  let best = null;
  let minZ = Infinity;
  let maxZ = -Infinity;
  const targetZ = flight.distance;
  const align = (spin, power, initialAim = 0) => {
    let aim = initialAim;
    for (let i = 0; i < MAX_AIM_ITERATIONS && evaluations < MAX_EVALUATIONS; i++) {
      evaluations++;
      const shot = runFlight({...flight, spin}, power, aim);
      if (!shot) return null;
      crossings++;
      const xError = shot.x / SCALE;
      const zError = shot.z / SCALE - targetZ;
      if (Math.abs(xError) <= AIM_TOLERANCE && shot.z > 0) {
        aligned++;
        minZ = Math.min(minZ, shot.z / SCALE);
        maxZ = Math.max(maxZ, shot.z / SCALE);
        const miss = Math.hypot(xError, zError);
        if (!best || miss < best.miss) best = {spin, power, aim, xError, zError, miss};
        return {spin, power, aim, xError, zError, miss};
      }
      if (shot.z <= 0) return null;
      aim += Math.atan2(shot.x, shot.z);
      if (Math.abs(aim) >= Math.PI / 2) return null;
    }
    return null;
  };

  const success = trial => {
    const {spin, power, aim} = trial;
    const landing = runFlight({...flight, spin}, power, aim, true);
    const aimDegrees = -aim / RAD;
    return {
      ...trial, status: 'Experimental', method: options.method ?? 'SuperSS-Dev Normal Dunk',
      landing: {x: landing.x / SCALE, y: landing.y / SCALE, z: landing.z / SCALE},
      path: landing.path.map(({x, y, z}) => ({x: x / SCALE, y: y / SCALE, z: z / SCALE})),
      time: landing.time, caliper: power * flight.range, percent: power * 100,
      aimDegrees, aimYards: flight.distance * Math.tan(aimDegrees * RAD), evaluations: evaluations + 1,
      seedPower, seedSpin: Number.isFinite(excel.spin) ? seedSpin : null,
    };
  };

  for (const spin of spins) {
    // Excel Power seeds the search; Excel Aim uses unverified screen units.
    const seeded = seedPower == null ? null : align(spin, seedPower);
    if (seeded?.miss <= PIN_TOLERANCE) return success(seeded);
    let previous = null;
    let previousPower = 0;
    for (const power of powers) {
      const current = power === seedPower ? seeded : align(spin, power, previous?.aim);
      if (current?.miss <= PIN_TOLERANCE) return success(current);
      // A null trajectory is not a lower-distance sample. Locate the first
      // valid descending intersection before deciding that power is too low.
      if (options.refineTransitions && !previous && current?.zError > 0 && power > previousPower) {
        let invalidPower = previousPower;
        let valid = current;
        for (let i = 0; i < 16; i++) {
          const trial = align(spin, (invalidPower + valid.power) / 2, valid.aim);
          if (trial?.miss <= PIN_TOLERANCE) return success(trial);
          if (trial) valid = trial;
          else invalidPower = (invalidPower + valid.power) / 2;
        }
        previous = valid;
      }
      if (previous && current && Math.sign(previous.zError) !== Math.sign(current.zError)) {
        brackets++;
        let low = previous;
        let high = current;
        for (let i = 0; i < MAX_BISECTIONS; i++) {
          const mid = align(spin, (low.power + high.power) / 2, (low.aim + high.aim) / 2);
          if (!mid) break;
          if (mid.miss <= PIN_TOLERANCE) return success(mid);
          if (Math.sign(mid.zError) === Math.sign(low.zError)) low = mid;
          else high = mid;
        }
      }
      previous = current;
      previousPower = power;
    }
  }
  if (best?.miss <= TARGET_YARDS) return success(best);
  const reason = evaluations >= MAX_EVALUATIONS ? 'ถึงจำนวนรอบสูงสุด'
    : !crossings ? 'ไม่พบการตัดระนาบหลุมขาลงในช่วง Power ที่ทดสอบ'
    : !aligned ? 'ปรับมุมให้เข้ากับแนวหลุมไม่สำเร็จ'
    : brackets ? 'มีช่วงคำตอบแต่ไม่ลู่เข้าถึง 0.02y' : 'ไม่พบช่วง Power ที่คร่อมระยะเป้าหมาย';
  return {status: 'No solution', reason, evaluations, best, diagnostics:{budgetExhausted:evaluations>=MAX_EVALUATIONS,crossings,aligned,brackets,minZ:Number.isFinite(minZ)?minZ:null,maxZ:Number.isFinite(maxZ)?maxZ:null}};
}
