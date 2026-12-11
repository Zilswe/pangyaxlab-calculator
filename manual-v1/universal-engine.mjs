import { calculateWorkbook } from './calculator.mjs';
import { estimateAim } from './estimated-aim.mjs';

const references = [
  { range: 280, workbook: '280-8', label: 'Special 280/+8' },
  { range: 286, workbook: '286-6', label: 'Ultimate 286/+6' },
  { range: 302, workbook: '302-8-dunk', label: 'My_ChoppeR 302/+8' },
];

export function estimatePlan(input) {
  if (input.club !== '1W' || input.shot !== 'dunk' || input.mode !== 'normal') {
    const range = input.mode === 'power' ? input.power : input.normal;
    const shot = input.shot === 'toma' ? 'Tomahawk' : 'Dunk';
    return { error: `ยังไม่มีแบบจำลองที่ผ่านการทดสอบสำหรับ ${input.club} ${shot}${Number.isFinite(range) ? ` ${range}y` : ''}` };
  }
  const { normal } = input;
  if (!Number.isInteger(normal) || normal < references[0].range || normal > references.at(-1).range) {
    return { error: 'ระยะอยู่นอกช่วงทดลอง 1W Dunk Normal 280–302y หรือไม่ใช่จำนวนเต็ม' };
  }
  const exact = references.find(ref => ref.range === normal);
  if (exact) return { anchors: [exact] };
  const upper = references.findIndex(ref => ref.range > normal);
  return { anchors: references.slice(upper - 1, upper + 1) };
}

export function blendSameSpin(lower, upper, target) {
  const span = upper.range - lower.range;
  if (!(span > 0) || target < lower.range || target > upper.range ||
      ![lower, upper].every(point => ['percent', 'caliper', 'pb', 'spin'].every(key => Number.isFinite(point[key]))) ||
      lower.spin !== upper.spin) return null;

  const weight = (target - lower.range) / span;
  const blend = (a, b) => a + (b - a) * weight;
  const percent = blend(lower.percent, upper.percent);
  const caliper = blend(lower.caliper, upper.caliper);
  const pb = blend(lower.pb, upper.pb);
  return {
    percent, caliper, pb, spin: lower.spin,
    scaledCaliper: blend(lower.caliper / lower.range, upper.caliper / upper.range) * target,
    percentCaliper: percent * target / 100,
  };
}

export async function calculateExperimental(loadWorkbook, input) {
  const { anchors, error } = estimatePlan(input);
  if (error) return { error };
  const workbooks = await Promise.all(anchors.map(anchor => loadWorkbook(anchor.workbook)));
  if (workbooks.some(book => !book)) return { error: 'โหลดชุดสูตรอ้างอิงไม่สำเร็จ' };

  const points = anchors.map(({ range, workbook }, index) => {
    const answer = calculateWorkbook(workbooks[index], { ...input, normal: range }, workbook);
    return { ...answer, range, caliper: answer.power };
  });
  if (points.some(point => point.error)) {
    return { error: 'ชุดอ้างอิงอย่างน้อยหนึ่งชุดคำนวณช็อตนี้ไม่ได้หรืออินพุตอยู่นอกช่วงตาราง' };
  }
  const model = points.length === 1 ? points[0] : blendSameSpin(...points, input.normal);
  if (!model || !Number.isFinite(model.spin)) {
    return { error: 'Spin ของชุดอ้างอิงต่างกันหรือขาดข้อมูล จึงงดประมาณผล' };
  }
  const aim = estimateAim(model.pb, { ...input, normal: input.normal });
  return {
    percent: model.percent, caliper: model.caliper, pb: model.pb, spin: model.spin,
    aim, anchors,
  };
}
