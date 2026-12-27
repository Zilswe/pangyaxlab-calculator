import test from 'node:test';
import assert from 'node:assert/strict';
import {measureGreenLine,lateralAngle} from '../docs/wind-reader/v5/ball-tilt.mjs';
const image=(angle,size=100)=>{const data=new Uint8ClampedArray(size*size*4);for(let x=0;x<size;x++){const y=Math.round(size/2+(x-size/2)*Math.tan(angle*Math.PI/180));if(y>=0&&y<size)data.set([30,220,90,255],4*(y*size+x));}return {data,width:size,height:size};};
test('signed image angles scale with HUD dimensions',()=>{for(const size of [70,140,280])for(const angle of [-15,-5,0,5,15]){const r=measureGreenLine(image(angle,size));assert.notEqual(r.angle,null);assert.ok(Math.abs(r.angle-angle)<.15);}});
test('missing and one-sided line abstain without zero substitution',()=>{const blank={data:new Uint8ClampedArray(40000),width:100,height:100};assert.equal(measureGreenLine(blank).angle,null);const half=image(5);for(let y=0;y<100;y++)for(let x=50;x<100;x++)half.data[4*(y*100+x)+3]=0;assert.equal(measureGreenLine(half).angle,null);});
test('lateral angle is geometry, with signed correction and actual flag distance',()=>{assert.ok(Math.abs(lateralAngle(1,100)-.572938697683)<1e-9);assert.equal(lateralAngle(-1,100),-lateralAngle(1,100));assert.equal(lateralAngle(1,0),null);});
test('partial curved line excludes left label and blue marker',()=>{
  const width=160,height=160,data=new Uint8ClampedArray(width*height*4);
  for(let x=50;x<154;x++) {
    const y=Math.round(77+7*((x-50)/103)**2);
    for(let dy=-2;dy<=2;dy++)data.set([25,230,90,255],4*((y+dy)*width+x));
  }
  for(let x=4;x<30;x++)for(let y=65;y<90;y++)data.set([25,230,90,255],4*(y*width+x));
  for(let x=70;x<85;x++)for(let y=78;y<90;y++)data.set([30,160,240,255],4*(y*width+x));
  const result=measureGreenLine({data,width,height});
  assert.notEqual(result.angle,null);
  assert.ok(result.angle>2 && result.angle<6);
});

test('occluded line selects same-direction fragments and avoids disconnected glyphs',()=>{
  for (const angle of [-10,5,10]) {
    const frame=image(angle,160);
    for(let y=0;y<160;y++) for(let x=54;x<108;x++) frame.data[4*(y*160+x)+3]=0;
    for(let y=62;y<81;y++) for(let x=72;x<87;x++) frame.data.set([30,150,230,255],4*(y*160+x));
    for(let y=82;y<106;y++) for(let x=61;x<76;x++) frame.data.set([30,205,80,255],4*(y*160+x));
    const reading=measureGreenLine(frame);
    assert.ok(reading.angle!==null,reading.reason);
    assert.ok(Math.abs(reading.angle-angle)<0.3, String(reading.angle));
    assert.ok(reading.confidence>=75 && reading.line.x2>reading.line.x1);
  }
});
