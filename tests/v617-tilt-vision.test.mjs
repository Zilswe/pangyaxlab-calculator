import test from 'node:test';
import assert from 'node:assert/strict';
import {measureGreenLine} from '../docs/wind-reader/v5/tilt-line.mjs';

function fixture(width,angle,phase) {
  const data=new Uint8ClampedArray(width*width*4);
  const centre=width/2, slope=Math.tan(angle*Math.PI/180);
  for (let y=0;y<width;y++) for (let x=0;x<width;x++) {
    const i=(y*width+x)*4;
    let rgb=[48,53,58];
    const line=centre+phase+(x-centre)*slope;
    // Integrate the stripe over each pixel. The generating angle is independent of the reader.
    const coverage=Math.max(0,Math.min(y+.5,line+1.55)-Math.max(y-.5,line-1.55));
    if (Math.abs(x-centre)>width*.10 && x>=width*.05 && x<width*.95) {
      rgb=rgb.map((v,c)=>v+coverage*([20,237,100][c]-v));
    }
    if (Math.hypot(x-centre,y-centre)<width*.09) rgb=[25,102,235];
    if (x<width*.16 && y>width*.59 && y<width*.66) rgb=[27,200,78];
    if (((x*97+y*137)%587)===0) rgb=[40,195,73];
    data.set([...rgb,255],i);
  }
  return {data,width,height:width};
}

const validation=[
  [103,-.09,.22],[137,.12,.41],[159,0,.37],[193,-.42,.69],[214,1.73,.53],[263,-7.29,.14],
];
test('held-out known-angle crops preserve direction and bound digital line error',()=>{
  const results=validation.map(([width,reference,phase])=>{
    const image=fixture(width,reference,phase);
    const r=measureGreenLine(image);
    assert.notEqual(r.angle,null,r.reason);
    const error=Math.abs(r.angle-reference);
    assert.ok(error<=.10,`${width}px, ${reference}°, error ${error}°`);
    if (reference) assert.equal(Math.sign(r.angle),Math.sign(reference));
    return {width,reference,angle:r.angle,error,confidence:r.confidence};
  });
  console.log(JSON.stringify({tiltSyntheticHoldout:results}));
});

test('two competing green lines abstain instead of selecting a false direction',()=>{
  const size=144;
  const left=fixture(size,-6,.37),right=fixture(size,6,.37);
  for (let i=0;i<left.data.length;i+=4) {
    if (right.data[i+1]>left.data[i+1]) left.data.set(right.data.slice(i,i+4),i);
  }
  assert.equal(measureGreenLine(left).angle,null);
});
