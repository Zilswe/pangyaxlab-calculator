import { angularError } from '../calibration.mjs';
import { dialDirection, windFromDirection } from './calculator-v1.5/geometry.mjs';
import { clubReferences, powerShotRange, shotMode } from './calculator-v1.5/club-profiles.mjs';
import { calculate, workbookFor } from './calculator-v1.5/calculator.mjs';
import { calculateExperimental } from './calculator-v1.5/universal-engine.mjs';
import { estimateAim } from './calculator-v1.5/estimated-aim.mjs';

export function manualWind(direction) {
  if (!Number.isFinite(direction) || direction < 0 || direction > 360) return null;
  const dial = dialDirection(direction);
  return { dial, ...windFromDirection(dial) };
}

export function screenshotWind(reading, handedness) {
  const angle = reading?.currentAngle;
  if (reading?.status !== 'Returned Angle' || !Number.isFinite(angle) || angle < 0 || angle >= 360 ||
      !['aligned', 'mirrored'].includes(handedness)) return null;
  // The arrowhead is TO, as on the V1.5 dial. Only the image axis is still unverified.
  const dial = dialDirection(handedness === 'mirrored' ? -angle : angle);
  return { dial, ...windFromDirection(dial), verification: 'Unverified' };
}

export function sharedShot(values) {
  const { club, shot, distance, elevation, wind, normal, powerBonus, card } = values;
  if (['cobra', 'spike'].includes(shot)) return { error: 'Calculator V1.5 ยังไม่มีสูตรสำหรับท่านี้' };
  if (!['1W', '2W', '3W'].includes(club) || !['dunk', 'toma'].includes(shot)) {
    return { error: 'เลือกไม้และประเภทช็อต' };
  }
  if (!Number.isFinite(wind)) return { error: 'กรอกความเร็วลมที่อ่านจากเกม' };
  if (wind < 0 || wind > 9) return { error: 'ชุดสูตรรองรับความเร็วลม 0–9 ตามค่าที่แสดงในเกม' };
  if (!Number.isFinite(distance) || distance <= 0 || !Number.isFinite(elevation) ||
      !Number.isInteger(normal) || normal <= 0) return { error: 'กรอกระยะหลุม ความสูง และระยะไม้ Normal' };
  const mode = values.mode ?? shotMode(shot);
  if (mode !== shotMode(shot)) {
    return { error: mode ? 'สูตรเดิมรองรับ Dunk Normal หรือ Tomahawk Power Shot เท่านั้น' :
      'โหมดจากภาพยัง Unverified เลือก Normal หรือ Power Shot ในช่องแก้ไขเอง' };
  }
  const power = powerShotRange({ normal, powerBonus, card });
  if (mode === 'power' && !Number.isFinite(power)) {
    return { error: 'กรอกโบนัส Power Shot และโบนัสการ์ด (กรอก 0 หากไม่มี)' };
  }
  return { club, shot, mode, distance, elevation, wind, normal, ...(mode === 'power' ? { power, card } : {}) };
}

export function dunkNormal(values) {
  if (values.mode === 'power') return { error: 'Power Shot ยังไม่รองรับในหน้านี้ รองรับ Dunk Normal' };
  if (values.shot && values.shot !== 'dunk') return { error: 'ท่านี้ยังไม่รองรับในหน้านี้ รองรับ Dunk Normal' };
  if (values.mode !== 'normal') return { error: 'ยังระบุโหมดเกจไม่ได้ ตรวจภาพแล้วเลือกโหมด' };
  const shot = sharedShot({ ...values, shot: values.shot || 'dunk' });
  if (!shot.error && shot.club !== '1W' && !workbookFor(shot)) {
    return { error: unsupportedWood(shot) };
  }
  return shot;
}

function unsupportedWood({ club, shot }) {
  const reference = clubReferences[club];
  if (!reference) return 'ยังไม่มีสูตร Excel สำหรับไม้ที่เลือก';
  return shot === 'dunk'
    ? `Excel รองรับ ${club} Dunk Normal ${reference.normal}y เท่านั้น`
    : `ยังไม่มีสูตร Excel สำหรับ ${club} และชุดระยะไม้/โบนัสที่เลือก`;
}

export async function calculatePath(loadWorkbook, shared, wind) {
  if (!wind) return { error: 'ไม่มีมุมลมสำหรับเส้นทางนี้' };
  if (shared.error) return shared;
  const shot = { ...shared, angle: wind.angle, windSide: wind.windSide };
  const name = workbookFor(shot);
  if (!name) {
    if (shot.club !== '1W') return { error: unsupportedWood(shot) };
    const result = await calculateExperimental(loadWorkbook, shot);
    return result.error ? result : { ...result, source: result.anchors.map(anchor => anchor.label).join(' / ') };
  }
  const cells = await loadWorkbook(name);
  if (!cells) return { error: 'โหลดตาราง Excel อ้างอิงไม่สำเร็จ' };
  const result = calculate(cells, shot);
  return result.error ? result : { ...result, caliper: result.power, aim: estimateAim(result.pb, shot), source: name };
}

export async function compareShots(loadWorkbook, values, manual, screenshot) {
  const shared = sharedShot(values);
  const [a, b] = await Promise.all([
    calculatePath(loadWorkbook, shared, manual), calculatePath(loadWorkbook, shared, screenshot),
  ]);
  const metric = (get) => {
    const left = get(a), right = get(b);
    return Number.isFinite(left) && Number.isFinite(right) ? right - left : null;
  };
  return {
    manual: a, screenshot: b,
    angularDifference: angularError(manual?.dial, screenshot?.dial),
    difference: a.error || b.error ? null : {
      percent: metric(row => row.percent), caliper: metric(row => row.caliper), pb: metric(row => row.pb),
      spin: metric(row => row.spin), aim: metric(row => row.aim?.aimDegrees),
    },
  };
}
