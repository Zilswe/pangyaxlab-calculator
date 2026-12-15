import { excel } from './excel.mjs';
import { estimateAim } from './estimated-aim.mjs';

// Only the two 3W Normal reference blocks bracketing 252y. See THREE-WOOD.md.
const references = [
  { key:'286-6-3w', range:246, first:18, min:121.1, max:222.4 },
  { key:'302-8-3w', range:262, first:19, min:133.37, max:237.6 },
];

async function readReference(load, input, direction, ref) {
  const cells = await load(ref.key);
  if (!cells) throw Error();
  const read = excel(cells, Object.fromEntries(
    [input.distance,input.elevation,input.wind,direction.angle,0,0,1]
      .map((value,i)=>['Calculadora!B'+(i+1),value])));
  const front = direction.windSide === 'VF';
  const pin = read(front?'CC!J101':'CC!J102');
  if (![input.distance,pin].every(y=>y>=ref.min && y<=ref.max)) return null;
  const [pb,excelPercent,caliper,spin] = [0,1,2,3].map(offset =>
    read('Calculadora!'+(front?'I':'J')+(ref.first+offset)));
  if (![pb,excelPercent,caliper].every(Number.isFinite) || excelPercent<60 || excelPercent>100 ||
      caliper<=0 || caliper>input.normal || !Number.isInteger(spin) || spin<0 || spin>11) return null;
  return {
    source:'3W '+ref.range+'y · '+ref.key, range:ref.range, excelPercent, caliper, spin, pb,
    percent:caliper/input.normal*100, aim:estimateAim(pb,input),
  };
}

export async function compareThreeWood(load,input,direction) {
  if (input.club!=='3W' || input.shot!=='dunk' || input.mode!=='normal' || input.normal!==252)
    return {error:'3W รองรับ 240y และโหมดทดลอง 252y เท่านั้น'};
  if (input.elevation < -25 || input.elevation > 20) return {error:'ความสูงอยู่นอกช่วง −25 ถึง 20m'};
  try {
    const rows = await Promise.all(references.map(ref=>readReference(load,input,direction,ref)));
    if (rows.some(row=>!row)) return {error:'ระยะก่อนหรือหลังชดเชย แรงตี หรือ Spin อยู่นอกช่วงตาราง 3W'};
    return {direction,rows,experimental:true,comparison:true};
  } catch {
    return {error:'โหลดหรือประเมินตาราง 3W ไม่สำเร็จ'};
  }
}

// Exact 3W knots only. Interpolation is deliberately unavailable.
export function readWood(load,input,direction) {
  const ref=references.find(r=>r.range===input.normal);
  return ref && input.club==='3W' && input.shot==='dunk' && input.mode==='normal'
    ? readReference(load,input,direction,ref) : null;
}
