import assert from 'node:assert/strict';
import test from 'node:test';
import {conflictingWoodRange,gameColumns,powerFromStrip} from '../docs/wind-reader/v5/capture-frame.mjs';

function frame(width,height,colorAt) {
  const data=new Uint8ClampedArray(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++) {
    data.set([...colorAt(x,y),255],(y*width+x)*4);
  }
  return {data,width,height};
}
test('main Power rail survives local occlusion and rejects conflicting segments or colored controls above',()=>{
  const colors={power:[222,43,60],normal:[32,72,201],neutral:[74,81,47],silver:[168,169,173]};
  const sample=(type,conflict=false)=>frame(270,40,(x,y)=>{
    if(y<6)return colors.power;
    if(y>=10&&y<15)return colors.silver;
    if(y>=20&&y<29&&!(x>=75&&x<130))return colors[conflict&&x>135?'normal':type];
    return colors.neutral;
  });
  const read=image=>powerFromStrip(image,[20,29],[10,15],2);
  assert.equal(read(sample('power')),'power');
  assert.equal(read(sample('normal')),'normal');
  assert.equal(read(sample('neutral')),null);
  assert.equal(read(sample('power',true)),null);
});

test('sidebar crop is symmetric and a detected HUD range only flags conflicting saved woods',()=>{
  const edge=(left,right)=>frame(240,64,(x,y)=>x<left||x>=right?[8,8,8]:[36+y%20,44,70]);
  assert.deepEqual(gameColumns(edge(12,240),2.25),{left:12,right:240});
  assert.deepEqual(gameColumns(edge(0,228),2.25),{left:0,right:228});
  assert.deepEqual(gameColumns(edge(12,240),1.6),{left:0,right:240});
  const set=Object.fromEntries(['1W','2W','3W'].map((k,i)=>[k,{base:320-20*i,card:8,ps1:10,ps2:20}]));
  assert.equal(conflictingWoodRange('3W',1,298,set),false);
  assert.equal(conflictingWoodRange('3W',1,280,set),false);
  assert.equal(conflictingWoodRange('1W',1,298,set),true);
  assert.equal(conflictingWoodRange('',1,298,set),false);
  assert.equal(conflictingWoodRange('2W',1,315,set),false);
});
