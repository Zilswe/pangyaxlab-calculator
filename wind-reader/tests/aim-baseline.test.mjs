import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {selectBaselineAim} from '../v4/aim-baseline.mjs';
import {calculateC} from '../v4/c-engine.mjs';
import {manualWind} from '../v4/integration.mjs';
import {solve} from '../v4/unified.mjs';

const files = new Map();
const load = id => {
  if (!files.has(id)) files.set(id,JSON.parse(readFileSync(new URL(`../v4/calculator-v1.5/${id}.json`,import.meta.url))));
  return files.get(id);
};
const profiles = [
  ['1W',280,302,210],['2W',260,282,185],['3W',240,262,185],
];

test('both original formulas cover every integer bearing and wind 1–9m for supported shots without history',async()=>{
  for(const [club,excelNormal,cNormal,distance] of profiles) {
    for(let speed=1;speed<=9;speed++) for(let dial=0;dial<=360;dial++) {
      const wind = manualWind(dial);
      const context = {club,shot:'dunk',mode:'normal',elevation:-3.65,aimSide:'right'};
      const excel = (await solve(load,()=>assert.fail('requires no model'),{
        ...context,normal:excelNormal,distance,wind:speed,powerBonus:10,card:8,spin:null,
      },wind)).result;
      const c = calculateC({...context,normal:cNormal,distance:219.50,speed,angle:wind.angle});
      const h = wind.dial>90 && wind.dial<270 ? 'VB':'VF';
      assert.equal(wind.windSide,h);
      assert.equal(wind.crosswind,dial===90 || dial===270);
      assert.ok(Math.abs(Math.sin(wind.angle*Math.PI/180)-Math.abs(Math.sin(dial*Math.PI/180)))<1e-12);
      const e = selectBaselineAim(excel,c,'excel');
      assert.equal(e?.engine,'excel',`${club} ${speed}m ${dial}° ${excel.error}`);
      assert.equal(e.aim,excel.aim.aimDegrees);
      assert.ok([excel.caliper,excel.percent,excel.spin].every(Number.isFinite));
      assert.equal(selectBaselineAim(excel,c,'c')?.aim,c.aim);
      assert.ok(Number.isFinite(c.aim));
      if (dial===0 || dial===180 || dial===360) assert.equal(c.aim,0);
    }
  }
});

test('fallback uses only an available Aim and does not fabricate Excel shot values',()=>{
  const excel = {aim:{aimDegrees:.2,side:'left'},caliper:240,percent:86,spin:10};
  const unavailable = {error:'นอกช่วงตาราง'};
  const c = {aim:.3,side:'right'};
  assert.deepEqual(selectBaselineAim(unavailable,c,'excel'),{...c,engine:'c'});
  assert.deepEqual(selectBaselineAim(excel,unavailable,'c'),
    {engine:'excel',aim:.2,side:'left',source:undefined});
  assert.equal(selectBaselineAim(unavailable,unavailable,'excel'),null);
  assert.deepEqual(excel,{aim:{aimDegrees:.2,side:'left'},caliper:240,percent:86,spin:10});
});
