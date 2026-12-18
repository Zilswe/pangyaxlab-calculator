import { cases } from './v412-cases.mjs';
const el=id=>document.getElementById(id);
const format=(v,suffix="",digits=2)=>Number.isFinite(v)?v.toFixed(digits)+suffix:"—";
const drafts = new Map();
const fields = {actualAim:'aim', actualSpin:'spin', actualCaliper:'caliper', actualPower:'power'};
let selected;
function render(reset=false){
 const c=cases[el("case").value];selected=c;
 const id = el('case').value;
 if(reset){
   const values = drafts.get(id) ?? c.actual;
   for(const [field,key] of Object.entries(fields)) el(field).value = values[key] ?? '';
 } else {
   drafts.set(id,Object.fromEntries(Object.entries(fields).map(([field,key])=>[key,el(field).value])));
 }
 el('copy').disabled = !!document.querySelector('#archive input:invalid');
 el('copy').textContent = 'คัดลอกผลเปรียบเทียบ';
 el("club").textContent=c.club+"y";el("distance").textContent=c.distance+"y";el("height").textContent=c.height+"m";el("wind").textContent=c.wind===null?"ไม่ทราบ":c.wind+"m";
 el("angle").textContent="มุมลม: "+c.angle;el("status").textContent=c.status+(drafts.has(id)?" · กำลังเทียบค่าที่แก้เอง ผลยิงเดิมไม่ยืนยันค่าใหม่":"");el("notes").textContent=c.notes;
 for(const [id,key,suffix] of [["predAim","aim","°"],["predPower","power","%"],["predCaliper","caliper","y"]])el(id).textContent=format(c.pred[key],suffix);
 for(const [id,input,key,suffix] of [["deltaAim","actualAim","aim","°"],["deltaPower","actualPower","power"," จุด %"],["deltaCaliper","actualCaliper","caliper","y"]]){
  const raw=el(input).value;const v=raw.trim()===""?NaN:Number(raw);const p=c.pred[key];el(id).textContent=Number.isFinite(v)&&Number.isFinite(p)?(v-p>=0?"+":"")+format(v-p,suffix):"—";
 }
}
el("case").addEventListener("change",()=>render(true));for(const id of ["actualAim","actualSpin","actualCaliper","actualPower"])el(id).addEventListener("input",()=>render(false));
el("reset").addEventListener("click",()=>{drafts.delete(el("case").value);render(true);});
el("copy").addEventListener("click",async()=>{const c=selected;const text=["PangyaXlab V4.12 Dunk",c.club+"y / "+c.distance+"y / "+c.height+"m","Wind "+(c.wind??"?")+"m · "+c.angle,el("status").textContent,...[["Aim","actualAim","predAim","deltaAim"],["Power","actualPower","predPower","deltaPower"],["Caliper","actualCaliper","predCaliper","deltaCaliper"]].map(([name,a,p,d])=>name+": actual "+(el(a).value||"unknown")+" / reference "+el(p).textContent+" / delta "+el(d).textContent),c.notes].join("\n");try{await navigator.clipboard.writeText(text);el("copy").textContent="คัดลอกแล้ว";}catch{el("copy").textContent="ไม่สามารถคัดลอกอัตโนมัติ";}});
render(true);
