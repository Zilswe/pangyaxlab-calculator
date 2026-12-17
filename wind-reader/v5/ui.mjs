import {calculateModel} from './model-engine.mjs';
import {inspectShotHud} from '../v4/hud-capture.mjs';
import {createSmartHistory} from './smart-history.mjs';
import {createInputHistory} from '../v4/input-history.mjs';
const $=id=>document.getElementById(id),history=createInputHistory(()=>localStorage);
const smart=createSmartHistory(localStorage);
const models = (await Promise.all(
  ['./models.json', './extra-models.json'].map(async path => {
    const response = await fetch(path);
    if (!response.ok) throw Error('โหลดชุดสูตรไม่สำเร็จ');
    return response.json();
  })
)).flat();
for(const m of models){const option=document.createElement('option');option.value=m.id;option.textContent=`${m.label} · ${m.side}${m.status==='Unsupported'?' · Unsupported':''}`;$('model').append(option);}
for(const [field,id]of [['distance','recentDistance'],['elevation','recentHeight']])for(const value of history.recent(field)){$(id).append(Object.assign(document.createElement('option'),{value}));}
const keys=['distance','height','wind','angle','slope','lie','screenMultiplier'];
function render(){
 const input=Object.fromEntries(keys.map(k=>[k,$(k).value.trim()===''?NaN:Number($(k).value)]));
 const model = models.find(m => m.id === $('model').value);
 const iron = model.id.startsWith('6i-');
 $('ironDistance').hidden = !iron;
 if (iron) {
   input.clubDistance = Number($('clubDistance').value);
   input.spin = 6;
 }
 const r = calculateModel(model, input);
 $('result').textContent=r.status==='Unsupported'?`Unsupported: ${r.reason}`:`Caliper ${r.caliper.toFixed(2)}y · Power ${r.percent.toFixed(2)}% · Spin ${r.spin.toFixed(3)} (ยังไม่ปัดเพื่อยิง)`;
 $('technical').textContent=JSON.stringify(r,null,2);
}
for(const [id,field,list]of [['distance','distance','recentDistance'],['height','height','recentHeight']]){$(id).addEventListener('input',()=>{$(list).replaceChildren();for(const row of smart.suggest(field,$(id).value,$('historyOrder').value))$(list).append(Object.assign(document.createElement('option'),{value:row.value}));});}
const manual=new Set();
$('inputs').addEventListener('input',e=>{manual.add(e.target.id);render();});
$('inputs').addEventListener('change',e=>{if(keys.includes(e.target.id))smart.record(e.target.id,e.target.value);if($('distance').value&&$('height').value)smart.pair($('distance').value,$('height').value);if(e.target.id==='distance')history.record('distance',e.target.value);if(e.target.id==='height')history.record('elevation',e.target.value);render();});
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

$('distance').addEventListener('change',()=>{
 $('paired').replaceChildren();for(const p of smart.pairs($('distance').value)){const button=document.createElement('button');button.type='button';button.textContent=`ใช้ความสูงคู่เดิม ${p.height}m`;button.onclick=()=>{$('height').value=p.height;manual.add('height');render();};$('paired').append(button);}
});
$('exportHistory').onclick=()=>{const a=document.createElement('a'),url=URL.createObjectURL(new Blob([smart.export()],{type:'application/json'}));a.href=url;a.download='pangyaxlab-v5-input-history.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
$('importHistory').onchange=async()=>{const file=$('importHistory').files[0];if(!file)return;try{smart.merge(await file.text());$('historyStatus').textContent='Merge สำเร็จ';}catch(e){$('historyStatus').textContent=e.message;}};
