import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import {detectMainPowerBar,detectShotMode,hudLayout} from '../docs/wind-reader/v4/shot-hud.mjs';
import {finalSlopeCorrection} from '../docs/wind-reader/v5/final-slope.mjs';
import {sideToAimDegrees} from '../docs/wind-reader/v5/ball-tilt.mjs';
import {integerSpinOptions} from '../docs/wind-reader/v5/precision-engine.mjs';
import {evaluateClubShot} from '../docs/wind-reader/v5/club-engine.mjs';

function gauge(width,height,fill,decoy) {
  const data=new Uint8ClampedArray(4*width*height),layout=hudLayout(width,height);
  const paint=([a,b,c,d],color)=>{
    for(let y=Math.round(b*height);y<Math.round(d*height);y++)
      for(let x=Math.round(a*width);x<Math.round(c*width);x++) data.set(color,(y*width+x)*4);
  };
  const [left,top,right,bottom]=layout.gauge;
  paint(layout.rim,[210,210,210,255]);
  paint(layout.strip,decoy);
  // A separate PS meter is deliberately filled in the opposite colour.
  paint([left,bottom+.04,right,bottom+.055],decoy);
  paint([left,top,right,bottom],fill);
  return {width,height,data};
}
test('main power bar decides red/blue independently of PS meter and special controls',()=>{
  const red=[231,35,71,255],blue=[45,134,219,255],grey=[90,85,81,255];
  for (const [w,h] of [[960,443],[960,540]]) {
    assert.equal(detectMainPowerBar(gauge(w,h,red,blue)).mode,'power');
    assert.equal(detectMainPowerBar(gauge(w,h,blue,red)).mode,'normal');
    assert.equal(detectMainPowerBar(gauge(w,h,grey,red)).mode,null);
    assert.equal(detectShotMode(gauge(w,h,red,grey)).mode,null);
  }
});

test('Experimental Tomahawk correction is isolated to the supported club/range/PS',()=>{
  const input={club:'1W',shot:'tomahawk',ps:1,fullRange:338,powerPercent:66,
    tiltDegrees:.5,currentSideYards:-.6};
  const result=finalSlopeCorrection(input);
  assert.equal(result.status,'experimental');
  assert.equal(result.correctionYards,-.465);
  assert.ok(Math.abs(result.finalSideYards+1.065)<1e-12);
  assert.equal(finalSlopeCorrection({...input,tiltDegrees:-.5}).correctionYards,.465);
  for (const variant of [{club:'2W'},{ps:2},{fullRange:320},{shot:'spike'},{legacySlope:.1}]) {
    assert.equal(finalSlopeCorrection({...input,...variant}).status,'unsupported');
  }
});

test('private Tomahawk Spin 5/6 cards retain original outputs and each receive independent Aim geometry',
  {skip:!process.env.V616_GAME_REFERENCE},()=>{
    const doc=JSON.parse(fs.readFileSync(process.env.V616_GAME_REFERENCE,'utf8'));
    const entry=doc.cases.find(c=>c.ball_tilt?.displayed_degrees!=null && c.inputs.shot==='Tomahawk');
    assert.ok(entry);
    const c=entry.inputs;
    // Lie/Slope are model comparison inputs, not claims about the recorded shot.
    const input={club:c.club,range:c.club_range_y,shot:'tomahawk',ps:1,psBonus:10,distance:c.distance_y,height:c.height_m,
      wind:c.wind_game_display_m,angle:c.wind_dial_angle_deg,lie:100,slope:0,maxSpin:21,screenMultiplier:1};
    const models=['models','extra-models','1w-toma-s7'].flatMap(name=>JSON.parse(fs.readFileSync(new URL('../docs/wind-reader/v5/'+name+'.json',import.meta.url))));
    const excel=evaluateClubShot(models,{club:input.club,shot:input.shot,ps:1,distance:input.range,spin:null},input.angle,input,true);
    const options=integerSpinOptions(input,excel);
    assert.equal(entry.shots.length,2);
    for (const shot of entry.shots) {
      const expected=shot.recommendation_display;
      assert.equal(shot.game_observation.result,'holed');
      const {result:r}=options.find(option=>option.spin===expected.spin);
      const before=structuredClone(r);
      assert.deepEqual([Number(r.caliper.toFixed(1)),Number(r.percent.toFixed(2)),Number(Math.abs(r.aimDegrees).toFixed(4)),Number(Math.abs(r.aimYards).toFixed(3))],
        [expected.caliper_y,expected.power_pct,expected.aim_deg,expected.aim_yards]);
      const result=finalSlopeCorrection({...input,fullRange:input.range,powerPercent:r.percent,
        tiltDegrees:entry.ball_tilt.displayed_degrees,currentSideYards:r.aimYards});
      assert.equal(result.status,'experimental');
      assert.equal(Number(Math.abs(result.correctionYards).toFixed(2)),shot.game_observation.additional_aim_yards);
      assert.ok(sideToAimDegrees(result.finalSideYards,input.distance)<r.aimDegrees);
      assert.deepEqual(r,before);
    }
});
