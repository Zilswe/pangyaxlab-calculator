// V4.12 comparison fixtures. Observations and model predictions are separate.
const cases={
"285a":{club:285,distance:224.42,height:-3.41,wind:7,angle:"114° / 66° VB",status:"ยืนยันลง 3/3",actual:{aim:1.92},pred:{aim:1.96,power:90.78,caliper:258.86},notes:"ผลยิงจริงยืนยันมุมเล็ง 1.92°; Power และ Caliper ที่ใช้จริงยังไม่ยืนยัน"},
"285b":{club:285,distance:227.73,height:-3.65,wind:6,angle:"40.7° VF",status:"ยืนยันลง 2/2 ที่ Aim 1.17° และ 1.18°",actual:{aim:1.17},pred:{aim:1.17,power:89.77,caliper:255.69},notes:"ค่าคาดการณ์ไม่ใช่ค่าที่อ่านจากเกจจริง"},
"291a":{club:291,distance:239.41,height:-7.55,wind:4,angle:"209° / 29° VB",status:"ยืนยันลง 30/30 · Spin 10",actual:{aim:0.55,spin:10,caliper:271.40,power:93.2646},pred:{aim:0.60,power:93.69,caliper:272.64},notes:"ค่าคาดการณ์อ้างอิงชุด My_ChoppeR 302/+8; ไม่ใช่สูตรที่ยืนยันสำหรับ 291y"},
"291b":{club:291,distance:230.83,height:-3.10,wind:1,angle:"159.1° / 20.9° VB",status:"ยืนยันลง 50/50 · Spin จริงไม่ยืนยัน",actual:{aim:0.10,caliper:263.60,power:90.66},pred:{aim:0.11,power:90.66,caliper:263.63},notes:"อย่าอนุมาน Spin 11 จากหน้าจอโปรแกรมว่าเป็นค่าที่ใช้จริง"},
"292a":{club:292,distance:227.73,height:-3.65,wind:null,angle:"ไม่ยืนยันมุมและความเร็วลมจากภาพผลยิง",status:"ผู้ใช้ยืนยันลงด้วย Spin 10",actual:{spin:10},pred:{},notes:"ภาพยืนยัน Spin 10 แต่ยังไม่มีชุด Power / Caliper / Aim ที่ตรวจสอบครบ"},
"292b":{club:292,distance:224.42,height:-3.41,wind:2,angle:"235.7° หน้าปัด / 55.7° VB",status:"ยังไม่ยืนยันผลยิง",actual:{},pred:{},notes:"Excel ทดลองแสดง Power 95.92282321%, Caliper 280.6y, Aim 1.9456°, Spin 10; ค่านี้เป็นผลทดลองที่ยังไม่ผ่านการสอบเทียบ ไม่ใช้เป็น prediction"}
};
const el=id=>document.getElementById(id);
const format=(v,suffix="",digits=2)=>Number.isFinite(v)?v.toFixed(digits)+suffix:"—";
let selected;
function render(reset=false){
 const c=cases[el("case").value];selected=c;
 if(reset){for(const [id,key] of [["actualAim","aim"],["actualSpin","spin"],["actualCaliper","caliper"],["actualPower","power"]])el(id).value=c.actual[key]??"";}
 el("club").textContent=c.club+"y";el("distance").textContent=c.distance+"y";el("height").textContent=c.height+"m";el("wind").textContent=c.wind===null?"ไม่ทราบ":c.wind+"m";
 el("angle").textContent="มุมลม: "+c.angle;el("status").textContent=c.status;el("notes").textContent=c.notes;
 for(const [id,key,suffix] of [["predAim","aim","°"],["predPower","power","%"],["predCaliper","caliper","y"]])el(id).textContent=format(c.pred[key],suffix);
 for(const [id,input,key,suffix] of [["deltaAim","actualAim","aim","°"],["deltaPower","actualPower","power"," จุด %"],["deltaCaliper","actualCaliper","caliper","y"]]){
  const raw=el(input).value;const v=raw.trim()===""?NaN:Number(raw);const p=c.pred[key];el(id).textContent=Number.isFinite(v)&&Number.isFinite(p)?(v-p>=0?"+":"")+format(v-p,suffix):"—";
 }
}
el("case").addEventListener("change",()=>render(true));for(const id of ["actualAim","actualSpin","actualCaliper","actualPower"])el(id).addEventListener("input",()=>render(false));
el("reset").addEventListener("click",()=>render(true));
el("copy").addEventListener("click",async()=>{const c=selected;const text=["PangyaXlab V4.12 Dunk",c.club+"y / "+c.distance+"y / "+c.height+"m","Wind "+(c.wind??"?")+"m · "+c.angle,c.status,...[["Aim","actualAim","predAim","deltaAim"],["Power","actualPower","predPower","deltaPower"],["Caliper","actualCaliper","predCaliper","deltaCaliper"]].map(([name,a,p,d])=>name+": actual "+(el(a).value||"unknown")+" / reference "+el(p).textContent+" / delta "+el(d).textContent),c.notes].join("\n");try{await navigator.clipboard.writeText(text);el("copy").textContent="คัดลอกแล้ว";}catch{el("copy").textContent="ไม่สามารถคัดลอกอัตโนมัติ";}});
render(true);