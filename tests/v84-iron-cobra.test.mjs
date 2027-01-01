import assert from 'node:assert/strict';
import test from 'node:test';
import {prepareNative} from '../docs/v83/research/v8/native-flight.mjs';
import {solveNative} from '../docs/v83/research/v8/native-solver.mjs';
import {parseHudOcr} from '../docs/v83/wind-reader/v4/shot-hud.mjs';

const profile={power:62,maxSpin:26,psCard:8,rangeMode:'profile',
  ranges:{'1W':328,'2W':308,'3W':288,'6I':146}};
const conditions={height:0,wind:0,angle:0,lie:100,slope:0,spin:9};

test('6I keeps its source loft and range, and adds PS bonuses once',()=>{
  const normal={...conditions,club:'6I',shot:'dunk',ps:0,distance:100};
  const config=prepareNative(normal,profile);
  assert.equal(config.range,146);
  assert.equal(config.club.power_base,140);
  assert.equal(config.club.degree,36);
  assert.equal(config.power.options.auxpart,6);
  assert.equal(prepareNative(normal,{...profile,power:80}).range,146);
  assert.equal(prepareNative(normal,{...profile,ranges:{}}).range,144);
  const toma={...normal,shot:'tomahawk',ps:1};
  assert.equal(prepareNative(toma,profile).range,164);
  for(const shot of [normal,toma]) {
    const wind=solveNative(shot,profile);
    const corrected=solveNative({...shot,nativeSlope:2},profile);
    assert.equal(corrected.best.spin,9);
    assert.notEqual(corrected.best.aimDegrees,wind.best.aimDegrees);
  }
});

test('Cobra uses all three wood families with native slope and keeps spin and range validation',()=>{
  for(const [club,distance] of [['1W',304],['2W',290],['3W',275]]) {
    const shot={...conditions,club,shot:'cobra',ps:1,distance};
    const wind=solveNative(shot,profile);
    const corrected=solveNative({...shot,nativeSlope:2},profile);
    assert.ok(wind.best);
    assert.ok(corrected.best);
    assert.notEqual(corrected.best.aimDegrees,wind.best.aimDegrees);
    assert.ok(corrected.best.miss<=.005);
    assert.equal(prepareNative({...shot,ps:0},profile).status,'Unsupported');
  }
  assert.equal(prepareNative({club:'6I',shot:'cobra',ps:1},profile).status,'Unsupported');
  assert.equal(parseHudOcr('club','6I',94).value,'6I');
  assert.equal(parseHudOcr('club','61',94).value,null);
});
