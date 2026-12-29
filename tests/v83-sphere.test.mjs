import assert from 'node:assert/strict';
import test from 'node:test';
import {spherePoints,fitSphereLine,combineSphereFrames,sphereOverlay} from '../docs/wind-reader/v5/sphere-slope.mjs';
import {solveNative} from '../docs/research/v8/native-solver.mjs';
import {prepareNative,nativeCrossing} from '../docs/research/v8/native-flight.mjs';

function ring(a,b,x) {
  const z=(-a*b*x+Math.sqrt(Math.max(0,1+b*b-(1+a*a+b*b)*x*x)))/(1+b*b);
  return a*x+b*z;
}
function synthetic(r,a,b,oneSide=false) {
  const width=2*r+21,height=width,c=r+10;
  const data=new Uint8ClampedArray(width*height*4);
  const paint=(x,y,color)=>data.set(color,4*(y*width+x));
  for(let i=-Math.floor(r*.93);i<=Math.floor(r*.93);i++) {
    if(oneSide && i<0) continue;
    const h=Math.round(r*ring(a,b,i/r));
    for(let dy=-1;dy<=1;dy++) paint(c+i,c+h+dy,[25,232,110,255]);
  }
  for(let x=-Math.round(r*.67);x<-r*.31;x++) for(let y=-12;y<=12;y++) paint(c+x,c+y,[25,232,110,255]);
  for(let y=-r*.13|0;y<=r*.13;y++) for(let x=-r*.13|0;x<=r*.13;x++)
    if(Math.hypot(x,y)<r*.13) paint(c+x,c+y,[15,120,245,255]);
  return {image:{data,width,height},ball:{x:c,y:c,r},marker:{x:c,y:c,r:r*.13}};
}
function read(a,b,r,oneSide=false) {
  const {image,ball,marker}=synthetic(r,a,b,oneSide);
  return fitSphereLine(spherePoints(image,ball,marker),r);
}

test('native pixels recover both axes and the source sign despite text and spin occlusion',()=>{
  for(const r of [54,82,116]) for(const [a,b] of [[.09,.12],[-.12,-.08],[0,.06]]) {
    const result=read(a,b,r);
    assert.ok(result,JSON.stringify({a,b,r}));
    assert.ok(Math.abs(result.a-a)<.009 && Math.abs(result.b-b)<.009,JSON.stringify({a,b,r,result}));
    assert.ok(Math.abs(result.nativeSlope+114.28*a/Math.hypot(1,a,b))<.85);
    for(const p of sphereOverlay(result)) {
      assert.ok(Math.abs(p.y-ring(result.a,result.b,p.x))<1e-12);
    }
  }
  assert.equal(read(.15,.07,66,true),null);
});

test('optional fusion accepts independent size-normalized fits and rejects conflicting poses',()=>{
  const a={sphere:read(.09,.12,58),radius:58};
  const b={sphere:read(.09,.12,92),radius:92};
  const c={sphere:read(-.09,.12,92),radius:92};
  const result=combineSphereFrames([a,b]);
  assert.ok(result && Math.abs(result.a-.09)<.01);
  assert.equal(combineSphereFrames([a,c]),null);
  assert.equal(combineSphereFrames([a,{sphere:null,radius:90}]),null);
});

test('fusion fits complementary incomplete frames and rejects incompatible fragments',()=>{
  const frame=(a,b,r,keep)=>{
    const {image,ball,marker}=synthetic(r,a,b);
    const points=spherePoints(image,ball,marker).filter(keep);
    return {points,radius:r,sphere:fitSphereLine(points,r)};
  };
  const left=frame(.024,.09,80,p=>p.x<-.20);
  const right=frame(.024,.09,100,p=>p.x>.20);
  const different=frame(-.11,-.05,100,p=>p.x>.20);
  const full=frame(.024,.09,100,()=>true);
  assert.equal(left.sphere,null);
  assert.equal(right.sphere,null);
  const joined=combineSphereFrames([left,right]);
  assert.ok(joined && Math.abs(joined.a-.024)<.008 && Math.abs(joined.b-.09)<.008);
  assert.equal(combineSphereFrames([full,different]),null);
  assert.equal(combineSphereFrames([left,left]),null);
});

test('source scalar modifies the joint six-family solve without adding a yard offset',()=>{
  for(const [club,base] of [['1W',320],['2W',300],['3W',280]]) for(const [shot,ps] of [['dunk',0],['tomahawk',1]]) {
    const input={club,shot,ps,range:base+18*ps,distance:200,height:-9,angle:152,wind:4,lie:98,slope:0,spin:5};
    const nativeSlope=read(.07,.13,72).nativeSlope;
    const player={curve:2};
    const wind=solveNative(input,player).best;
    const {best}=solveNative({...input,nativeSlope},player);
    assert.ok(wind && best);
    assert.equal(best.spin,5);
    assert.notEqual(best.aim,wind.aim);
    assert.notEqual(best.caliper,wind.caliper);
    const crossing=nativeCrossing(prepareNative({...input,nativeSlope},player),5,best.power,best.aim);
    assert.ok(Math.hypot(crossing.x,crossing.z-input.distance)<=.005);
  }
});
