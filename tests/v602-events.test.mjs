import {createPrivateReferenceUI} from '../docs/wind-reader/v5/private-reference.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as clubEngine from '../docs/wind-reader/v5/club-engine.mjs';
import {conflictingWoodRange} from '../docs/wind-reader/v5/capture-frame.mjs';
import * as shotSelection from '../docs/wind-reader/v5/shot-selection.mjs';
import {createSmartHistory} from '../docs/wind-reader/v5/smart-history.mjs';
import {createInputHistory} from '../docs/wind-reader/v4/input-history.mjs';

test('V6.0.2 real UI handlers: special shots, upload reset, history focus and profile preservation',async()=>{
 const html=fs.readFileSync(new URL('../docs/v5/index.html',import.meta.url),'utf8');
 let document;
 class Element {
  constructor(id='',tag='div'){this.id=id;this.tagName=tag.toUpperCase();this._value='';this.children=[];this.dataset={};this.listeners={};this.hidden=id.endsWith('Menu');this.style={setProperty(){}};}
  get value(){return String(this._value??'')} set value(v){this._value=v}
  get options(){return this.children}
  get selectedOptions(){return this.children.filter(option=>option.value===this.value)}
  get childElementCount(){return this.children.length}
  addEventListener(type,fn){(this.listeners[type]??=[]).push(fn)}
  async fire(type){const e={target:this,preventDefault(){}};for(const fn of this.listeners[type]??[])await fn(e);}
  dispatchEvent(e){void this.fire(e.type)}
  append(...x){this.children.push(...x)} prepend(...x){this.children.unshift(...x)}
  replaceChildren(...x){this.children=x}
  querySelector(){return null} querySelectorAll(){return []} closest(){return null}
  setAttribute(){} removeAttribute(){} toggleAttribute(){}
  focus(){document.activeElement=this;return this.fire('focus')}
 }
 const elements=new Map();
 for(const m of html.matchAll(/id="([^"]+)"/g))elements.set(m[1],new Element(m[1]));
 for(const m of html.matchAll(/<select id="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g)){
  const e=elements.get(m[1]);e.tagName='SELECT';
  for(const o of m[2].matchAll(/<option([^>]*)>([^<]*)<\/option>/g)){
   const option=new Element('','option');option.value=o[1].match(/value="([^"]*)"/)?.[1]??o[2];option.textContent=o[2];e.append(option);
   if(o[1].includes('selected'))e.value=option.value;
  }
  if(!e.children.some(o=>o.value===e.value))e.value=e.children[0]?.value??'';
 }
 const buttons=['clubDistance','distance','height'].map(id=>{let b=new Element('','button');b.dataset.historyField=id;return b});
 document={body:new Element('body'),getElementById:id=>elements.get(id),createElement:tag=>new Element('',tag),querySelectorAll:()=>buttons,addEventListener(){},activeElement:null};
 const profiles=Object.fromEntries([['1W',300],['2W',280],['3W',260]].map(([club,base])=>[club,{base,card:8,ps1:10,ps2:20}]));
 const saved=JSON.stringify(profiles);
 const store=new Map([['pangyaxlab.v5.clubSet.v1',saved],['pangyaxlab.v5.smartInputHistory.v1',JSON.stringify({version:1,entries:[{field:'distance',value:224.42,count:1,time:1},{field:'height',value:-3.41,count:1,time:1}],pairs:[]})]]);
 const localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
 const context=vm.createContext({document,window:{},localStorage,URL,Event,performance,conflictingWoodRange,clearTimeout,setTimeout,fetch:async()=>({ok:true,json:async()=>[]}),...clubEngine,...shotSelection,profileFields:clubEngine.fields,createSmartHistory,createInputHistory,
  createPrivateReferenceUI,createAimCalibrationUI:()=>({update:()=>null}),aimPbPresentation:()=>null,createRealAnalyzer:()=>async()=>({status:'Failed'}),screenshotWind:()=>null,initWindCrop:()=>async()=>{},
  captureFrame:async file=>{await file.gate;return {image:file}},
  readMainPower:file=>({mode:file.mode}),
  inspectShotHud:async(file,mode,field)=>{await Promise.resolve();if(file.gate)await file.gate;mode({mode:file.mode});for(const [key,value]of Object.entries({club:'1W',range:file.mode==='normal'?300:318,distance:225.42,elevation:-3.41,wind:4}))field(key,{value});}
 });
 const source=fs.readFileSync(new URL('../docs/wind-reader/v5/ui.mjs',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'').replaceAll('import.meta.url','"https://test.invalid/ui.mjs"');
 await vm.runInContext('(async()=>{'+source+'})()',context);
 const get=id=>elements.get(id),select=async(id,v)=>{get(id).value=v;await get(id).fire('change')};
 assert.equal(get('engine-mode').value,'hybrid');
 assert.equal(get('actualSpin').value,'');
 for(const engine of ['hybrid','excel','physics']){
  await select('engine-mode',engine);
  for(const [club,base]of [['1W',300],['2W',280],['3W',260]]){
   await select('club',club);
   for(const [shot,defaultPS] of [['dunk','0'],['tomahawk','1'],['spike','1']]){
    await select('ps','2');
    await select('shot',shot);
    assert.equal(get('ps').value,defaultPS,engine+' '+club+' '+shot);
    assert.equal(get('clubDistance').value,String(base+(defaultPS==='1'?18:0)));
    assert.equal(get('spin').value,'');
    for(const [ps,bonus] of [['0',0],['1',18],['2',28]]){
     await select('ps',ps);
     await get('slope').fire('input');
     assert.equal(get('ps').value,ps);
     assert.equal(get('clubDistance').value,String(base+bonus));
    }
   }
   const otherShots = get('shot').options.map(option=>option.value)
    .filter(shot=>shot&&!['dunk','tomahawk','spike'].includes(shot));
   for(const shot of otherShots){
    await select('ps','2');await select('shot',shot);
    assert.equal(get('ps').value,'2');
    for(const [ps,bonus] of [['0',0],['1',18],['2',28]]){
     await select('ps',ps);
     assert.equal(get('ps').value,ps);
     assert.equal(get('clubDistance').value,String(base+bonus));
    }
   }
   await select('shot','dunk');
   assert.equal(get('ps').value,'0');
   assert.equal(get('clubDistance').value,String(base));
  }
 }
 for(const [id,expected]of [['distance','224.42'],['height','-3.41']]){
  await get(id).focus();assert.equal(get(id+'Menu').hidden,false);assert.equal(document.activeElement,get(id));
  const item=get(id+'Menu').children.find(e=>e.textContent===expected);assert.ok(item);item.onclick();
  assert.equal(get(id).value,expected);assert.equal(document.activeElement,get(id));assert.equal(get(id+'Menu').hidden,true);
 }
 for(const mode of ['normal','power',null]){
  await select('club','1W');await select('shot','spike');await select('ps','2');get('lie').value='custom';get('lieValue').value='93';get('photo').files=[{mode}];
  const upload=get('photo').fire('change');assert.equal(get('lie').value,'100');assert.equal(get('lieValue').value,'100');assert.equal(get('shot').value,'');assert.equal(get('ps').value,'');
  await upload;assert.equal(get('shot').value,mode==='power'?'tomahawk':mode==='normal'?'dunk':'');assert.equal(get('ps').value,mode==='power'?'1':mode==='normal'?'0':'');assert.equal(get('clubDistance').value,mode==='power'?'318':mode==='normal'?'300':'');
 }
 let finishMode;
 const gate=new Promise(resolve=>{finishMode=resolve});
 get('photo').files=[{mode:'power',gate}];
 const slowUpload=get('photo').fire('change');
 await select('club','2W');
 await select('shot','spike');
 await select('ps','2');
 finishMode();
 await slowUpload;
 assert.equal(get('shot').value,'spike');
 assert.equal(get('ps').value,'2');
 assert.equal(get('clubDistance').value,'308');
 await select('shot','dunk');
 assert.equal(store.get('pangyaxlab.v5.clubSet.v1'),saved);
 assert.equal(JSON.parse(store.get('pangyaxlab.v5.lastInput.v1')).values.ps,'0');
 assert.doesNotMatch(html,/\blist="(?:recentDistance|recentHeight|clubDistances)"/);
});
