import {advancedInput} from './advanced-solver.mjs';
import {simulateAdvanced} from './advanced-flight.mjs';
import {finalSlopeCorrection} from './final-slope.mjs?v=6.1.7';
import {sideToAimDegrees} from './ball-tilt.mjs?v=ocr1810';

const RAD = Math.PI / 180;
const UNITS_PER_YARD = 3.2;
const NATIVE_SLOPE_SCALE = 0.00875;
const unavailable = reason => ({status:'Unsupported', reason});

export function compareTilt({input, card, tiltDegrees, nativeSlope, tiltConfirmed}) {
  const {power, spin, yards} = card;
  const {distance} = input;
  if (![power, yards, distance].every(Number.isFinite) || power <= 0 || power > 100 || distance <= 0 ||
      !Number.isInteger(spin) || spin < 0 || spin > 21) return null;
  const aim = sideYards => ({sideYards, aimDegrees:sideToAimDegrees(sideYards,distance)});
  const baseline = aim(yards);
  const stop = reason => ({baseline, legacy:unavailable(reason), physics:unavailable(reason)});
  if (input.slope !== 0 || input.physicsSlope !== 0) return stop('ต้องตั้ง Excel และ Physics Slope เป็น 0 เพื่อป้องกันการชดเชยซ้ำ');
  if (!tiltConfirmed || !Number.isFinite(tiltDegrees)) return stop('ยืนยันมุมหลังเผื่อลมก่อนเปรียบเทียบ');

  const legacyResult = finalSlopeCorrection({club:input.club,shot:input.shot,ps:input.ps,fullRange:input.range,
    powerPercent:power,tiltDegrees,currentSideYards:yards});
  const legacy = legacyResult.status === 'unsupported' ? unavailable(legacyResult.reason) : {
    ...aim(legacyResult.finalSideYards), status:legacyResult.status, correctionYards:legacyResult.correctionYards,
  };
  const flight = advancedInput(input);
  if (flight.status) return {baseline,legacy,physics:flight};
  if (nativeSlope == null && Math.abs(tiltDegrees) >= 90) {
    return {baseline,legacy,physics:unavailable('มุมทดลองต้องอยู่ระหว่าง −90° ถึง +90°')};
  }
  // The source converts scalar slope-break units to -normalX with 0.00875.
  // Interpreting a signed HUD line as a physical cross-grade is a hypothesis.
  const slope = nativeSlope ?? Math.tan(tiltDegrees * RAD) / NATIVE_SLOPE_SCALE;
  if (!Number.isFinite(slope) || slope * tiltDegrees < 0 ||
      (tiltDegrees === 0 && slope !== 0)) return {baseline,legacy,physics:unavailable('ตรวจเครื่องหมายและสเกล Slope ที่กรอก')};
  if (slope === 0) return {baseline,legacy,physics:{...baseline,status:'Experimental',correctionYards:0,shiftZ:0}};

  const nativeAim = -baseline.aimDegrees * RAD;
  const flat = simulateAdvanced({...flight,spin,slope:0},power/100,nativeAim);
  const tilted = simulateAdvanced({...flight,spin,slope},power/100,nativeAim);
  if (!flat || !tilted) return {baseline,legacy,physics:unavailable('วิถีไม่ตัดระดับหลุมขณะตก')};
  // At the same Power and Spin, preserve the baseline model's lateral crossing.
  // The differential leaves the trusted Wind Aim intact, even with baseline residual.
  let trial = tilted;
  let trialAim = nativeAim;
  for (let i=0; i<12; i++) {
    const dx = trial.x-flat.x;
    if (Math.abs(dx)/UNITS_PER_YARD <= 0.001) {
      const final = aim(distance*Math.tan(-trialAim));
      const correctionYards = final.sideYards-yards;
      return {baseline,legacy,physics:{...final,status:'Experimental',correctionYards,
        opposesUphill:correctionYards*tiltDegrees > 0,
        shiftZ:(trial.z-flat.z)/UNITS_PER_YARD, residualX:dx/UNITS_PER_YARD}};
    }
    if (trial.z<=0) break;
    trialAim += Math.atan2(dx,trial.z);
    if (Math.abs(trialAim)>=Math.PI/2) break;
    trial = simulateAdvanced({...flight,spin,slope},power/100,trialAim);
    if (!trial) break;
  }
  return {baseline,legacy,physics:unavailable('หาค่า Aim ด้านข้างที่คง Power และ Spin เดิมไม่ได้')};
}
