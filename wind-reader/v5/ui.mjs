import {candidates, selectShot} from './shot-selection.mjs';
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
for(const [field,id]of [['distance','recentDistance'],['elevation','recentHeight']])for(const value of history.recent(field)){$(id).append(Object.assign(document.createElement('option'),{value}));}
$('inputs').addEventListener('submit', event => event.preventDefault());
const keys = ['distance','height','wind','angle','slope','lie','clubDistance'];
const number = id => $(id).value === '' ? NaN : Number($(id).value);
const option = value => Object.assign(document.createElement('option'), {value});
const selected = () => ({club:$('club').value, shot:$('shot').value, ps:number('ps'),
  spin:$('spin').value === '' ? null : number('spin'), distance:number('clubDistance')});

function render() {
  const customLie = $('lie').value === 'custom';
  const customResolution = $('resolution').value === 'custom';
  $('customLie').hidden = !customLie;
  $('customResolution').hidden = !customResolution;

  const choice = selected();
  $('clubDistances').replaceChildren(...[...new Set(candidates(choice).map(p => p.distance))].map(option));
  const direction = number('angle');
  const input = {distance:number('distance'), height:number('height'), wind:number('wind'),
    slope:number('slope'), lie:number(customLie ? 'lieValue' : 'lie'),
    screenMultiplier:number(customResolution ? 'screenMultiplier' : 'resolution')};

  $('metrics').hidden = true;
  $('technical').textContent = '';
  if (![choice.distance,direction,...Object.values(input)].every(Number.isFinite)) {
    $('result').textContent = 'กรอกข้อมูลให้ครบ';
    return;
  }

  const selectedShot = selectShot(models, choice, direction);
  if (!selectedShot.model) {
    $('result').textContent = 'Unsupported · ' + selectedShot.reason;
    return;
  }
  const {model,wind,profile} = selectedShot;
  input.angle = wind.angle;
  if (profile.club === '6I') Object.assign(input, {clubDistance:profile.distance,spin:6});
  const result = calculateModel(model,input);
  const side = wind.crosswind ? 'ลมขวาง' : wind.side === 'head' ? 'ลมต้าน' : 'ลมส่ง';
  $('technical').textContent = JSON.stringify({...result,excelAngle:wind.angle,windSide:side},null,2);
  if (result.status === 'Unsupported') {
    $('result').textContent = 'Unsupported · ' + result.reason;
    return;
  }
  $('result').textContent = side + ' · Power ' + result.percent.toFixed(2) + '%';
  $('caliper').textContent = result.caliper.toFixed(2) + 'y';
  $('aim').textContent = result.aimScreen?.toFixed(3) ?? '—';
  $('spinOutput').textContent = result.spin.toFixed(3);
  $('pb').textContent = result.pbScreen?.toFixed(3) ?? '—';
  $('metrics').hidden = false;
}

for (const id of ['club','shot','ps','spin']) {
  $(id).addEventListener('change', () => {
    if (id === 'club') {
      if ($('club').value === '6I') $('shot').value = 'iron';
      else if ($('shot').value === 'iron') $('shot').value = 'dunk';
    }
    const profile = candidates(selected())[0];
    if (profile && !manual.has('clubDistance')) $('clubDistance').value = profile.distance;
    render();
  });
}
for(const [id,field,list]of [['distance','distance','recentDistance'],['height','height','recentHeight']]){$(id).addEventListener('input',()=>{$(list).replaceChildren();for(const row of smart.suggest(field,$(id).value,$('historyOrder').value))$(list).append(Object.assign(document.createElement('option'),{value:row.value}));});}
const manual=new Set();
$('inputs').addEventListener('input',e=>{manual.add(e.target.id);render();});
$('inputs').addEventListener('change',e=>{if(keys.includes(e.target.id))smart.record(e.target.id==='clubDistance'?'normal':e.target.id,e.target.value);if($('distance').value&&$('height').value)smart.pair($('distance').value,$('height').value);if(e.target.id==='distance')history.record('distance',e.target.value);if(e.target.id==='height')history.record('elevation',e.target.value);render();});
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
