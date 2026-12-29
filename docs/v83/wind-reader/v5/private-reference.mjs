export const PRIVATE_REFERENCE_KEY='pangyaxlab.privateReferences.v1';
const fingerprint=row=>JSON.stringify({environment:Object.fromEntries([...numbers,'club','shot','course','hole'].map(key=>[key,row.environment[key]])),actual:Object.fromEntries(actualNumbers.map(key=>[key,row.actual[key]]))});
const numbers=['range','distance','height','wind','angle','lie','slope','ps'];
const actualNumbers=['caliper','spin','aimDegrees','sideYards','power','ballTilt'];
function normalize(row) {
  const source=row.environment??row.context;
  if(!source||!row.actual)throw Error('ต้องมี environment และ actual พร้อมหน่วยองศาเกม');
  const environment=Object.fromEntries(numbers.map(key=>[key,source[key]??null]));
  for(const value of Object.values(environment))if(value!==null&&!Number.isFinite(value))throw Error('ข้อมูลสภาพช็อตต้องเป็นตัวเลข');
  environment.club=String(source.club??'');environment.shot=String(source.shot??'');
  environment.course=String(source.course??'');environment.hole=String(source.hole??'');
  const actual=Object.fromEntries(actualNumbers.map(key=>[key,row.actual[key]??null]));
  for(const value of Object.values(actual))if(value!==null&&!Number.isFinite(value))throw Error('ค่าผลยิงต้องเป็นตัวเลข');
  if(actual.spin!==null&&(!Number.isInteger(actual.spin)||actual.spin<0||actual.spin>21))throw Error('Actual Spin ต้องเป็นจำนวนเต็ม 0–21');
  if(!environment.club||!environment.shot)throw Error('ข้อมูลไม้และท่าตีไม่ครบ');
  return {...row,environment:{...source,...environment},actual:{...row.actual,...actual},provenance:String(row.provenance??'Imported private reference'),units:{aim:'game-degrees',side:'yards'},usage:'reference-only'};
}
export function createPrivateReferences(storage) {
  const load=()=>{
    const text=storage.getItem(PRIVATE_REFERENCE_KEY);if(text===null)return [];
    const data=JSON.parse(text);if(data.schema!=='pangyaxlab.privateReferences'||data.version!==1||!Array.isArray(data.references))throw Error('ข้อมูลอ้างอิงเดิมอ่านไม่ได้ · เก็บต้นฉบับไว้');
    return data.references.map(normalize);
  };
  return {load,merge(data){
    if(typeof data==='string')data=JSON.parse(data);
    if(data?.schema&&data.schema!=='pangyaxlab.privateReferences')throw Error('คนละ schema · ไม่เดาหน่วย Aim');
    const input=data?.schema==='pangyaxlab.privateReferences'&&data.version===1?data.references:data?.environment&&data.actual?[data]:null;
    if(!Array.isArray(input))throw Error('JSON ไม่ใช่ข้อมูลอ้างอิงองศาเกม · ไม่แปลง Aim Excel โดยคาดเดา');
    const incoming=input.map(normalize),existing=load(),next=[...existing],prints=new Set(existing.map(fingerprint));
    let added=0;
    for(const row of incoming){const fp=fingerprint(row);if(prints.has(fp))continue;prints.add(fp);next.push(row);added++;}
    storage.setItem(PRIVATE_REFERENCE_KEY,JSON.stringify({schema:'pangyaxlab.privateReferences',version:1,references:next}));return {added,total:next.length};
  },export(){return JSON.stringify({schema:'pangyaxlab.privateReferences',version:1,references:load()},null,2);}};
}
export function matchingReferences(rows,input) {
  return rows.filter(row=>row.environment.club===input.club&&row.environment.shot===input.shot&&numbers.every(key=>row.environment[key]!==null&&Number.isFinite(input[key])&&Math.abs(row.environment[key]-input[key])<1e-8)&&
    (!input.course||!row.environment.course||input.course===row.environment.course)&&(!input.hole||!row.environment.hole||input.hole===row.environment.hole)&&
    (input.spin==null||row.actual.spin===input.spin));
}
export function createPrivateReferenceUI($,storage,onChange) {
  const store=createPrivateReferences(storage);
  const status=message=>{$('private-reference-status').textContent=message;};
  const count=()=>{try{status('ข้อมูลอ้างอิงในเครื่อง '+store.load().length+' รายการ · แสดงเปรียบเทียบเท่านั้น');}catch(error){status(error.message);}};count();
  $('private-reference-import').addEventListener('change',async()=>{
    const file=$('private-reference-import').files?.[0];if(!file)return;
    try{const r=store.merge(await file.text());status('Merge เพิ่ม '+r.added+' / รวม '+r.total+' · ไม่ปรับสูตร');onChange();}catch(error){status(error.message);}
  });
  $('private-reference-export').addEventListener('click',()=>{
    try{const url=URL.createObjectURL(new Blob([store.export()],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='xlab-private-references.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(error){status(error.message);}
  });
  return {update(input){
    try{
      const matches=matchingReferences(store.load(),input);
      $('private-reference-output').textContent=matches.map(row=>{
        const a=row.actual,side=a.aimDegrees<0?'ซ้าย':a.aimDegrees>0?'ขวา':'ตรง';
        return 'อ้างอิงส่วนตัว · Caliper '+(a.caliper??'ไม่ทราบ')+'y · Actual Spin '+(a.spin??'ไม่ทราบ')+' · Aim เกม '+(a.aimDegrees==null?'ไม่ทราบ':Math.abs(a.aimDegrees)+'° '+side)+' · Side '+(a.sideYards==null?'ไม่ทราบ':Math.abs(a.sideYards)+'y')+' · ไม่ใช่ค่าชดเชยอัตโนมัติ';
      }).join('\n');
    }catch(error){status(error.message);}
  }};
}
