import assert from 'node:assert/strict';
import test from 'node:test';
import {locateBall,measureBallLine} from '../docs/wind-reader/v5/ball-vision.mjs';

function fixture(radius,angle,{oneSide=false,textOnly=false}={}) {
  const width=2*radius+1,height=width,data=new Uint8ClampedArray(width*height*4);
  const paint=(x,y,color)=>data.set(color,4*(y*width+x));
  const slope=Math.tan(angle*Math.PI/180);
  for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
    const d=Math.hypot(x-radius,y-radius);
    const line=radius+slope*(x-radius);
    const glyphX=x>radius*.42&&x<radius*.91&&x%9<4;
    let color=d>radius*.92?[15,15,20,255]:[76,76,105,255];
    if(!textOnly && (!oneSide||x>radius) && Math.abs(y-line)<2 && d<radius*.96) color=[35,222,105,255];
    if(glyphX && y>radius*.76 && y<radius*1.24) color=[35,222,105,255];
    if(d<radius*.14) color=[20,140,255,255];
    paint(x,y,color);
  }
  return {data,width,height};
}

test('multi-scale rim fitting centres the HUD ball when its size and placement vary',()=>{
  for(const radius of [29,49,74]) {
    const width=230,height=240,data=new Uint8ClampedArray(width*height*4);
    const cx=104,cy=126;
    for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
      const d=Math.hypot(x-cx,y-cy);
      const color=d<radius*.17?[20,140,255,255]:d>radius?[180,181,185,255]:
        d>radius-4?[12,12,15,255]:[76,76,105,255];
      data.set(color,4*(y*width+x));
    }
    const result=locateBall({data,width,height},{x:cx-18,y:cy+14},100);
    if(radius<33) assert.equal(result,null); // outside the configured scale band
    else {
      assert.ok(result);
      assert.ok(Math.hypot(result.x-cx,result.y-cy)<4);
      assert.ok(Math.abs(result.r-radius)<5);
    }
  }
});

test('paired fit separates green HUD glyphs and blue spin marker at several sizes',()=>{
  for(const r of [42,70,110]) for(const angle of [-8,0,8]) {
    const result=measureBallLine(fixture(r,angle),{x:r,y:r,r:r*.14});
    assert.ok(result.angle!==null,JSON.stringify({r,angle,result}));
    assert.ok(result.confidence>=82);
    assert.ok(Math.abs(result.angle-angle)<.7);
    assert.ok(result.line.x1<r*.4 && result.line.x2>r*1.6);
  }
});

test('text, one-sided evidence and failed geometry never provide an angle',()=>{
  for(const variant of [{textOnly:true},{oneSide:true}]) {
    assert.equal(measureBallLine(fixture(70,4,variant),{x:70,y:70,r:9}).angle,null);
  }
  const empty={data:new Uint8ClampedArray(180*180*4),width:180,height:180};
  assert.equal(locateBall(empty,{x:90,y:90},90),null);
});
