const KEY = 'pangyaxlab:shot-validation:v1';
const $ = id => document.getElementById(id);
const numeric = ['normal','power','spin','distance','elevation','windSpeed','windDirection','predCaliper','predPower','predAim','predLateral','actualGauge','actualPower','actualAim','actualLateral'];
let rows = [];
try { const value = JSON.parse(localStorage.getItem(KEY) || '[]'); if (Array.isArray(value)) rows = value.filter(validRow); } catch {}
function validRow(r) { return r && typeof r === 'object' && typeof r.shotId === 'string' && ['train','holdout'].includes(r.split) && ['in','miss','unknown'].includes(r.outcome); }
function finite(v) { return typeof v === 'number' && Number.isFinite(v); }
function signedAngle(value, side) { return finite(value) && ['left','right'].includes(side) ? Math.abs(value) * (side === 'left' ? -1 : 1) : null; }
function errorFor(r, metric) {
  if (r.outcome !== 'in') return null;
  if (metric === 'aim') {
    const a = signedAngle(r.predAim, r.predSide), b = signedAngle(r.actualAim, r.actualSide);
    return a !== null && b !== null ? Math.abs(a-b) : null;
  }
  if (metric === 'lateral') {
    const a = signedAngle(r.predLateral, r.predSide), b = signedAngle(r.actualLateral, r.actualSide);
    return a !== null && b !== null ? Math.abs(a-b) : null;
  }
  if (metric === 'power') return finite(r.predPower) && finite(r.actualPower) ? Math.abs(r.predPower-r.actualPower) : null;
  return null;
}
function persist() { localStorage.setItem(KEY, JSON.stringify(rows)); render(); }
function metric(list, metric, unit) {
  const values = list.map(r => errorFor(r,metric)).filter(finite);
  return values.length ? `${(values.reduce((a,b)=>a+b,0)/values.length).toFixed(3)}${unit} (n=${values.length}, สูงสุด ${Math.max(...values).toFixed(3)}${unit})` : 'ข้อมูลไม่เพียงพอ';
}
function el(tag, value) { const node = document.createElement(tag); node.textContent = String(value ?? '—'); return node; }
function render() {
  const tbody = $('rows'); tbody.replaceChildren();
  rows.forEach((r,i) => {
    const tr = document.createElement('tr');
    [r.shotId,r.split,r.club,`${r.distance ?? '—'}y`,`${r.predAim ?? '—'}° → ${r.actualAim ?? '—'}°`,r.actualGauge ?? '—',r.outcome].forEach(v=>tr.append(el('td',v)));
    const td=el('td',''); const button=el('button','ลบ'); button.type='button';
    button.addEventListener('click',()=>{ if(confirm('ลบช็อต '+r.shotId+' ?')) {rows.splice(i,1);persist();} });
    td.append(button);tr.append(td);tbody.append(tr);
  });
  const summary=$('summary');summary.replaceChildren();
  for(const split of ['train','holdout']) {
    const subset=rows.filter(r=>r.split===split);
    const p=el('p',`${split === 'train' ? 'Calibration / Train' : 'Validation / Holdout'}: ${subset.length} ช็อต | ลง ${subset.filter(r=>r.outcome==='in').length} | ไม่ลง ${subset.filter(r=>r.outcome==='miss').length} | MAE มุม ${metric(subset,'aim','°')} | MAE ด้านข้าง ${metric(subset,'lateral','y')} | ต่างแรงตี ${metric(subset,'power',' จุด %')}`);
    summary.append(p);
  }
}
$('record').addEventListener('submit',e=>{
  e.preventDefault();
  const f=e.currentTarget, raw=Object.fromEntries(new FormData(f));
  for(const key of numeric) raw[key]=String(raw[key] ?? '').trim()==='' ? null : Number(raw[key]);
  if(!raw.shotId.trim() || !finite(raw.normal) || raw.normal<=0 || !finite(raw.distance) || raw.distance<=0 || !finite(raw.power) || !finite(raw.spin) || !finite(raw.windSpeed) || raw.windSpeed<0 || !finite(raw.elevation)) {
    $('status').textContent='กรอกข้อมูลจำเป็นให้ถูกต้อง';return;
  }
  if(rows.some(r=>r.shotId===raw.shotId)) { $('status').textContent='รหัสช็อตซ้ำ กรุณาใช้รหัสใหม่';return; }
  raw.savedAt=new Date().toISOString();rows.push(raw);
  try {persist();$('status').textContent='บันทึกในเบราว์เซอร์นี้แล้ว ควรส่งออก JSON สำรอง';} catch {rows.pop();render();$('status').textContent='บันทึกไม่สำเร็จ พื้นที่จัดเก็บอาจเต็มหรือถูกปิด';}
});
function download(name,content,type) {
  const blob=new Blob([content],{type});const url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
$('json').addEventListener('click',()=>download('pangyaxlab-shots-v1.6.json',JSON.stringify(rows,null,2),'application/json'));
$('csv').addEventListener('click',()=>{
  const cols=['shotId','savedAt','split','club','shotType',...numeric,'windQuality','windSide','predSide','actualSide','outcome','missSide','notes'];
  const csv=[cols.join(','),...rows.map(r=>cols.map(k=>{const v=String(r[k]??'');return '"'+v.replaceAll('"','""')+'"';}).join(','))].join('\r\n');
  download('pangyaxlab-shots-v1.6.csv','\uFEFF'+csv,'text/csv;charset=utf-8');
});
$('import').addEventListener('change',async e=>{
  const file=e.target.files?.[0];if(!file)return;
  try {
    if(file.size>2_000_000) throw Error('ไฟล์ใหญ่เกิน 2 MB');
    const incoming=JSON.parse(await file.text());
    if(!Array.isArray(incoming) || !incoming.every(validRow))throw Error('โครงสร้างข้อมูลไม่ถูกต้อง');
    const ids=new Set(rows.map(r=>r.shotId));let added=0;
    for(const r of incoming){if(!ids.has(r.shotId)){rows.push(r);ids.add(r.shotId);added++;}}
    persist();$('status').textContent='นำเข้า '+added+' ช็อต (ข้ามรหัสซ้ำ)';
  }catch(err){$('status').textContent='นำเข้าไม่ได้: '+err.message;}
  e.target.value='';
});
render();