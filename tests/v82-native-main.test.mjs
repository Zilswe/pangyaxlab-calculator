import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {parseSuperSSSlope} from '../docs/research/v8/native-slope-input.mjs';
import {nativeCrossing,prepareNative} from '../docs/research/v8/native-flight.mjs';
import {solveNative} from '../docs/research/v8/native-solver.mjs';

const sample={club:'1W',range:320,shot:'dunk',ps:0,distance:212,height:-11,wind:5,angle:133,lie:98,slope:0};

test('accepts only explicit native units and does not convert optical HUD degrees',()=>{
  assert.deepEqual(parseSuperSSSlope('-4.5'),{nativeSlope:-4.5});
  assert.deepEqual(parseSuperSSSlope('2, 90, -3'),{nativeSlopeVector:{x:2,z:-3},nativeSlopeYaw:Math.PI/2});
  for(const value of ['', '3°', '0.43 HUD', '2,3', '2,400,3', '2,0,']) assert.equal(parseSuperSSSlope(value),null);
  assert.equal(prepareNative({...sample,hudTilt:.4}).status,'Unsupported');
  assert.equal(prepareNative({...sample,slope:1,nativeSlope:2}).status,'Unsupported');
  assert.equal(prepareNative({...sample,nativeSlope:2,nativeSlopeVector:{x:2,z:0}}).status,'Unsupported');
});

test('source vector encoding matches checkValidInputSlope and source launch in both axes', {skip:!process.env.PANGYA_REFERENCE_JS},()=>{
  const source=readFileSync(process.env.PANGYA_REFERENCE_JS,'utf8');
  const launch=vm.runInNewContext(source+`
  (text,f,spin,power,yaw)=>{
    const ball=new Ball(), wind=new Wind(), club=new Club(), tree=new QuadTree();
    club.init(CLUB_INFO._1W);
    wind.wind=f.wind;wind.degree=(360-f.angle)%360;
    const native=checkValidInputSlope(text);
    let reference=0;
    if (native instanceof Vector3D) {reference=native.y;ball.slope=native.clone();ball.slope.y=1;}
    else ball.slope=new Vector3D(-native*slope_break_to_curve_slope,1,0);
    tree.initShot(ball,club,wind,{position:new Vector3D(0,0,0),distance:f.distance,ground:f.lie,percentShot:power,
      mira_rad:yaw,slope_mira_rad:reference,shot:SHOT_TYPE.DUNK,ps:0,spin:spin/30,curva:f.curve,power:f.power});
    const plane=f.height*1.094*3.2;
    for(let k=0;k<3000;k++) {
      const a=ball.position.clone();tree.ballProcess(.02);const b=ball.position;
      if(b.y<a.y&&a.y>=plane&&b.y<=plane) {
        const t=(plane-a.y)/(b.y-a.y);return {x:(a.x+(b.x-a.x)*t)/3.2,z:(a.z+(b.z-a.z)*t)/3.2};
      }
    }
  }`);
  for(const text of ['-2','2','2,15,-3','-2,-15,3','0,45,2']) {
    const flight=prepareNative({...sample,...parseSuperSSSlope(text)},{curve:3});
    const a=nativeCrossing(flight,8,.7,.02),b=launch(text,flight,8,.7,.02);
    assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<1e-10);
  }
});

test('joint native solve preserves same-Spin Wind Aim lookup for both shot families across all woods',()=>{
  for(const [club,range] of [['1W',320],['2W',300],['3W',280]]) for(const [shot,ps] of [['dunk',0],['tomahawk',1]]) {
    const input={...sample,club,range:range+18*ps,shot,ps};
    const player={curve:2,maxSpin:12};
    const wind=solveNative(input,player);
    const tilted=solveNative({...input,...parseSuperSSSlope('2,15,-3')},player);
    assert.equal(wind.status,'Experimental');
    assert.equal(tilted.status,'Experimental');
    assert.ok(tilted.best.miss<=.005 && Number.isFinite(wind.windBySpin[tilted.best.spin]));
    const flight=prepareNative({...input,...parseSuperSSSlope('2,15,-3')},player);
    const point=nativeCrossing(flight,tilted.best.spin,tilted.best.power,tilted.best.aim);
    assert.ok(Math.hypot(point.x,point.z-input.distance)<=.005);
  }
});
