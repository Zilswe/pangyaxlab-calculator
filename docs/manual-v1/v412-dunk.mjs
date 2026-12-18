// V4.11 d84e316: integration.mjs (manualWind, calculatePath) and adaptive-shot.mjs.
// Same formula modules and workbook data as wind-reader/v4/calculator-v1.5.
import { compareThreeWood } from './v412-three-wood.mjs';
import { dialDirection, windFromDirection } from './geometry.mjs';
import { calculate, calculateWorkbook, workbookFor } from './calculator.mjs';
import { calculateExperimental, estimatePlan } from './universal-engine.mjs';
import { estimateAim } from './estimated-aim.mjs';

export function manualWind(direction) {
  if (!Number.isFinite(direction) || direction < 0 || direction > 360) return null;
  const dial = dialDirection(direction);
  return { dial, ...windFromDirection(dial) };
}

export async function calculatePath(loadWorkbook, shared, wind) {
  if (!wind) return { error: 'ไม่มีมุมลมสำหรับเส้นทางนี้' };
  if (shared.error) return shared;
  const shot = { ...shared, angle: wind.angle, windSide: wind.windSide };
  const name = workbookFor(shot);
  if (!name) {
    if (shot.club !== '1W') return { error: 'รองรับเฉพาะ 1W' };
    const result = await calculateExperimental(loadWorkbook, shot);
    return result.error ? result : { ...result, source: result.anchors.map(anchor => anchor.label).join(' / ') };
  }
  const cells = await loadWorkbook(name);
  if (!cells) return { error: 'โหลดตาราง Excel อ้างอิงไม่สำเร็จ' };
  const result = calculate(cells, shot);
  return result.error ? result : { ...result, caliper: result.power, aim: estimateAim(result.pb, shot), source: name };
}

export async function calculateAdaptiveShot(load, input, wind) {
  const result = await calculatePath(load, input, wind);
  if (!result.error || input.normal === 285 || !wind || input.error) return { result, candidates: [] };
  const plan = estimatePlan(input);
  if (plan.anchors?.length !== 2) return { result, candidates: [] };

  const points = await Promise.all(plan.anchors.map(async anchor => {
    const cells = await load(anchor.workbook);
    if (!cells) return null;
    const values = { ...input, normal: anchor.range, angle: wind.angle, windSide: wind.windSide };
    const row = calculateWorkbook(cells, values, anchor.workbook);
    if (row.error || !Number.isInteger(row.spin) || row.spin < 0 || row.spin > 30) return null;
    return {
      range: anchor.range, source: anchor.label, percent: row.power / input.normal * 100,
      excelPercent: row.percent, caliper: row.power, pb: row.pb, spin: row.spin,
      aim: estimateAim(row.pb, input),
    };
  }));
  if (points.some(point => !point) || points[0].spin === points[1].spin) return { result, candidates: [] };
  // Carry over each anchor's own Caliper, PB and discrete Spin as a scenario.
  // The gauge percent is a unit conversion for the target Normal range.
  return { result, candidates: points };
}

export const supportedSpin = spin => Number.isInteger(spin) && spin >= 0 && spin <= 11;

export async function dunk(load, { club='1W', experimental=false, normal, distance, elevation, wind, dial }) {
  const direction = manualWind(dial);
  if (!direction || !Number.isInteger(normal) || !Number.isFinite(distance) || distance <= 0 ||
      !Number.isFinite(elevation) || !Number.isInteger(wind) || wind < 0 || wind > 9)
    return { error: 'กรอกข้อมูลให้ครบ ลม 0–9 และหน้าปัด 0–360°' };
  if (!['1W','3W'].includes(club)) return {error:'ยังไม่รองรับไม้ที่เลือก'};
  const input = { club, shot:'dunk', mode:'normal', normal, distance, elevation, wind };
  if (club==='3W' && normal!==240) {
    if (normal===252 && !experimental) return {error:'3W 252y ยังไม่มีสูตรตรง Spin 0–11 เปิด Experimental เพื่อเทียบสองตาราง'};
    return compareThreeWood(load,input,direction);
  }
  const { result, candidates } = await calculateAdaptiveShot(load, input, direction);
  if (result.error && !candidates.length) return result;
  const rows = candidates.length ? candidates : [result];
  if (!rows.every(row => supportedSpin(row.spin))) return { error: 'Spin อยู่นอกช่วง 0–11' };
  return { direction, rows, experimental: !!result.anchors || !!candidates.length };
}
