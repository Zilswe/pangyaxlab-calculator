// Read a local extracted XlabSnap.html. Only the two pure calculation
// fragments are evaluated. No original UI, assets or capture code is loaded.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {fitSphereLine} from '../docs/wind-reader/v5/sphere-slope.mjs';
import {nativeCrossing,prepareNative} from '../docs/research/v8/native-flight.mjs';
import {solveNative} from '../docs/research/v8/native-solver.mjs';

const html=readFileSync(process.argv[2],'utf8');
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(match=>match[1]);
const physics=scripts.find(script=>script.includes('class Sim'));
const vision=scripts.find(script=>script.includes('function readBall(im)'));
const readCode=vision.slice(vision.indexOf('function readBall(im)'),vision.indexOf('// the ground % from'));
const unit=vision.match(/^const unit = .*?;/m)[0];
const snap=vm.runInNewContext(physics+'\n({Sim,solve,answer,land})');
const optics=vm.runInNewContext(unit+'\n'+readCode+'\n({readBall,leanOf})');

const ring=(x,a,b)=>a*x+b*(-a*b*x+Math.sqrt(1+b*b-(1+a*a+b*b)*x*x))/(1+b*b);
const results=[];
for(const [a,b] of [[.09,.12],[-.12,-.08],[0,.06]]) {
  const width=1513,height=1040,data=new Uint8ClampedArray(width*height*4),points=[];
  const cx=125.9,cy=height-125.3,r=65;
  for(let x=64;x<=187;x++) {
    const t=(x+.5-cx)/r,y=ring(t,a,b);
    points.push({x:t,y});
    for(let offset=-2;offset<=2;offset++) {
      const py=Math.round(cy+r*y-.5)+offset;
      data.set([21,245,125,255],4*(py*width+x));
    }
  }
  const direct=optics.readBall({width,height,data});
  const pooled=optics.leanOf([points.map(({x,y})=>[65*x,65*y])]);
  const mobile=fitSphereLine(points,65);
  const expected=-114.28*a/Math.hypot(1,a,b);
  assert.ok(direct.slope!==null && pooled!==null && mobile);
  assert.ok(Math.abs(direct.slope-expected)<.8);
  assert.ok(Math.abs(pooled-mobile.nativeSlope)<1e-7);
  results.push({ideal:expected,snapRead:direct.slope,snapLean:pooled,v83:mobile.nativeSlope});
}

const flight=[];
for(const [i,base] of [320,300,280].entries()) for(const kind of [0,1]) {
  const range=base+18*kind,pwr=21,psCard=8;
  const input={club:(i+1)+'W',range,shot:kind?'tomahawk':'dunk',ps:kind,distance:205,height:-9,
    wind:4,angle:125,lie:98,slope:0,spin:5,nativeSlope:-3.24};
  const player={power:pwr,psCard,curve:2};
  const cfg=prepareNative(input,player);
  const s={pwr,aux:cfg.power.options.auxpart,psCard,club:i,kind,ps:kind,distance:input.distance,height:input.height,
    wind:input.wind,degree:360-input.angle,ground:98,spin:5,curve:2,slope:input.nativeSlope};
  const direct=snap.solve(s),answer=snap.answer(s),native=solveNative(input,player).best;
  assert.ok(direct&&answer&&native);
  const simul=new snap.Sim(s);
  simul.init(native.power,native.aim);
  assert.ok(Math.abs(simul.slopeX+input.nativeSlope*.00875)<1e-12);
  const atSamePower=snap.land(s,{mira:native.aim,alt:s.height*1.094*3.2},native.power);
  const v8Cross=nativeCrossing(cfg,5,native.power,native.aim);
  const delta=Math.hypot(atSamePower.side-v8Cross.x,atSamePower.long-(v8Cross.z-input.distance));
  assert.ok(delta<1e-8);
  flight.push({club:input.club,shot:input.shot,sameControlsDeltaYards:delta,snapContinuousPercent:100*direct.power,
    snapAnswerPercent:answer.pct,v83Percent:100*native.power,v83MissYards:native.miss});
}
console.log(JSON.stringify({vision:results,flight},null,2));
