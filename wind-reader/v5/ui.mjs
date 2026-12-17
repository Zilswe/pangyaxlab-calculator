import {calculateModel} from './model-engine.mjs';
import {inspectShotHud} from '../v4/hud-capture.mjs';
import {createInputHistory} from '../v4/input-history.mjs';
const $=id=>document.getElementById(id),history=createInputHistory(()=>localStorage);
const models=await (await fetch('./models.json')).json();
for(const m of models){const option=document.createElement('option');option.value=m.id;option.textContent=`${m.label} · ${m.side}${m.status==='Unsupported'?' · Unsupported':''}`;$('model').append(option);}
for(const [field,id]of [['distance','recentDistance'],['elevation','recentHeight']])for(const value of history.recent(field)){$(id).append(Object.assign(document.createElement('option'),{value}));}
const keys=['distance','height','wind','angle','slope','lie','screenMultiplier'];
function render(){
 const input=Object.fromEntries(keys.map(k=>[k,$(k).value.trim()===''?NaN:Number($(k).value)]));
 const r=calculateModel(models.find(m=>m.id===$('model').value),input);
 $('result').textContent=r.status==='Unsupported'?`Unsupported: ${r.reason}`:`Caliper ${r.caliper.toFixed(2)}y · Power ${r.percent.toFixed(2)}% · Spin ${r.spin.toFixed(3)} (ยังไม่ปัดเพื่อยิง)`;
 $('technical').textContent=JSON.stringify(r,null,2);
}
const manual=new Set();
$('inputs').addEventListener('input',e=>{manual.add(e.target.id);render();});
$('inputs').addEventListener('change',e=>{if(e.target.id==='distance')history.record('distance',e.target.value);if(e.target.id==='height')history.record('elevation',e.target.value);render();});
let generation=0;
$('photo').addEventListener('change',async()=>{
 const token=++generation,file=$('photo').files[0];if(!file)return;
 manual.clear();for(const k of ['distance','height','wind','angle'])$(k).value='';render();
 const status=[];$('ocr').textContent='กำลังอ่านภาพ';
 await inspectShotHud(file,()=>{},(field,r)=>{
 if(token!==generation)return;
 const id={distance:'distance',elevation:'height',wind:'wind'}[field];
 if(id&&r.value!==null&&!manual.has(id))$(id).value=r.value;
 status.push(`${field}: ${r.value??r.reason} (${r.confidence??0}/100)`);$('ocr').textContent=status.join(' · ');render();
 },()=>token===generation);
});
render();
