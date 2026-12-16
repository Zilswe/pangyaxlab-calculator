import { excel } from './calculator-v1.5/excel.mjs';
import { estimateAim } from './calculator-v1.5/estimated-aim.mjs';

// Only used after the legacy 302/+8 range guard rejects Auto. Keep the
// workbook's INDEX expression (including its rounding), never clamp the row.
export function checkTomahawk302(cells, input) {
  const vf = input.windSide === 'VF';
  const column = vf ? 'E' : 'F';
  const lookup = cells[vf ? 'CC!E15' : 'CC!E16'];
  if (lookup?.[1] !== 'INDEX') throw new Error('Missing Caliper table');
  const [range, index] = lookup[2];
  const params = [input.distance,input.elevation,input.wind,input.angle,0,0,1];
  const read = excel({...cells, index}, Object.fromEntries(
    params.map((v,i) => ['Calculadora!B'+(i+1),v])));
  const gauge = read('Caliper!F363');
  if (gauge !== input.power) throw new RangeError('gauge');
  const pin = read(vf ? 'CC!J11' : 'CC!J12');
  const row = read('index');
  const size = range[1].length;
  const output = n => read('Calculadora!'+column+n);
  const percent = output(4);
  const spin = output(6);
  const source = '302-8 · Tomahawk '+input.windSide+' · เกจ '+gauge+'y · Spin '+spin;
  const detail = source+' · ระยะหลังปรับ '+pin.toFixed(2)+'y · Caliper INDEX '+row+' (1–'+size+')';
  if (row < 1 || row > size || pin > read('CC!B4') ||
      (pin < read('CC!B8') && row !== 1) || percent > 100) {
    return {error: 'Unsupported · '+detail+' · ไม่มี Caliper ที่รองรับ จึงไม่แนะนำค่าตี'};
  }
  // A raw hole distance outside the pin interval can still map to a valid
  // adjusted pin. ROUNDUP also maps a narrow band just under 80% to row 1.
  const caliper = output(5);
  const pb = output(3);
  if (![caliper,pb,percent,spin].every(Number.isFinite) || caliper <= 0 || caliper > gauge + 1e-8)
    throw new RangeError('outputs');
  return {percent,caliper,pb,spin,source:detail,level:'Experimental · ขอบตาราง Excel',
    aim:estimateAim(pb,input)};
}
