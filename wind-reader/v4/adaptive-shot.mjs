import { calculatePath } from './integration.mjs';
import { calculateWorkbook } from './calculator-v1.5/calculator.mjs';
import { estimatePlan } from './calculator-v1.5/universal-engine.mjs';
import { estimateAim } from './calculator-v1.5/estimated-aim.mjs';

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
