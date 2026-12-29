import assert from 'node:assert/strict';
import test from 'node:test';
import {DEFAULT_PLAYER,nativeCrossing,prepareNative} from '../docs/research/v8/native-flight.mjs';
import {solveNative} from '../docs/research/v8/native-solver.mjs';
import {advancedInput} from '../docs/wind-reader/v5/advanced-solver.mjs';
import {simulateAdvanced} from '../docs/wind-reader/v5/advanced-flight.mjs';

const input={club:'1W',shot:'dunk',ps:0,range:320,distance:210,height:-10,wind:4,angle:135,lie:100,slope:0};

test('Power Slot and nominal plus PS-only bonuses use the source equation once',()=>{
  const player={...DEFAULT_PLAYER,rangeMode:'profile',power:20,card:5,psCard:8,ranges:{'1W':320}};
  assert.equal(prepareNative(input,player).range,320);
  assert.equal(prepareNative({...input,shot:'tomahawk',ps:1},player).range,338);
  assert.equal(prepareNative({...input,shot:'tomahawk',ps:1,range:338},{...player,rangeMode:'hud'}).range,338);
  assert.equal(prepareNative({...input,slope:1},player).status,'Unsupported');
  assert.equal(prepareNative({...input,hudTilt:.1},player).status,'Unsupported');
});

test('identical native equipment matches the prior pinned-source flight on all six families',()=>{
  for (const [club,range] of [['1W',320],['2W',300],['3W',280]]) {
    for (const [shot,ps] of [['dunk',0],['tomahawk',1]]) {
      const c={...input,club,range:range+ps*18,shot,ps};
      const point=nativeCrossing(prepareNative(c),10,.72,.017);
      const old=simulateAdvanced({...advancedInput(c),spin:10},.72,.017);
      assert.ok(point && old);
      assert.ok(Math.hypot(point.x-old.x/3.2,point.z-old.z/3.2)<1e-9);
      const result=solveNative({...c,spin:10},DEFAULT_PLAYER);
      assert.equal(result.status,'Experimental');
      assert.ok(result.best.miss<=.005);
    }
  }
});

test('automatic Spin stays inside the player limit; Curve and native slope change flight',()=>{
  const player={...DEFAULT_PLAYER,maxSpin:3};
  const result=solveNative(input,player);
  assert.ok(result.best.spin<=3);
  const config=prepareNative(input,player);
  const base=nativeCrossing(config,2,.7,0);
  for (const modified of [{...config,nativeSlope:1},{...config,curve:.05}]) {
    assert.ok(Math.abs(nativeCrossing(modified,2,.7,0).x-base.x)>.001);
  }
});
