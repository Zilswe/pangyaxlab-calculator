import { sharedShot } from './integration.mjs';

const tables = new Map();
function load(key) {
  if (!tables.has(key)) tables.set(key, fetch(new URL('../../manual-v1/'+key+'.json',import.meta.url))
    .then(response => response.ok ? response.json() : Promise.reject(Error('table')))
    .catch(() => { tables.delete(key); return null; }));
  return tables.get(key);
}

export async function renderComparison(target, {values, wind, holdProfile}, current) {
  const input = sharedShot(values);
  if (holdProfile || input.error || !wind) {
    target.textContent = holdProfile || input.error || 'กรอกหรือเลือกมุมลมก่อนเปรียบเทียบ';
    return;
  }
  target.textContent = 'กำลังโหลดตาราง 3W…';
  try {
    const {compareThreeWood} = await import('../../manual-v1/v412-three-wood.mjs');
    const answer = await compareThreeWood(load,input,wind);
    if (!current()) return;
    if (answer.error) { target.textContent = answer.error; return; }
    const [low,high] = answer.rows;
    target.textContent = 'Experimental · ผลจากไม้ต้นทาง ไม่ใช่สูตร 252y · Power เทียบเกจ 252y · Δ = 262y − 246y';
    const table = document.createElement('table');
    table.createCaption().textContent = wind.dial+'° → '+wind.angle+'° '+wind.windSide;
    function line(labels, header=false) {
      const row = table.insertRow();
      labels.forEach((value,i)=>{
        const cell = document.createElement(header || !i ? 'th' : 'td');
        cell.textContent = value;
        row.append(cell);
      });
    }
    line(['3W','246y','262y','Δ'],true);
    function metric(label,get,digits=2) {
      const a=get(low), b=get(high), delta=Number((b-a).toFixed(digits));
      line([label,a.toFixed(digits),b.toFixed(digits),(delta>0?'+':'')+delta.toFixed(digits)]);
    }
    metric('Power %',r=>r.percent);
    metric('Caliper y',r=>r.caliper);
    metric('PB',r=>r.pb,3);
    metric('Aim °',r=>r.aim.aimDegrees,3);
    metric('Spin',r=>r.spin,0);
    target.append(table,'Aim เป็นค่าประมาณ · Δ Power เป็นจุดเปอร์เซ็นต์ · ไม่มีการเลือกตารางให้อัตโนมัติ');
  } catch {
    if (current()) target.textContent = 'เปิดตารางทดลองไม่ได้ กรุณาลองอีกครั้ง';
  }
}
