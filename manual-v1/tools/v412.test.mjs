import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cases} from '../v412-cases.mjs';
import {manualWind,dunk,supportedSpin} from '../v412-dunk.mjs';
import {formatPB4} from '../result-format.mjs';

const load = name => JSON.parse(readFileSync(new URL('../'+name+'.json',import.meta.url)));
const replay = (id,changes={}) => {
  const c = cases[id];
  return dunk(load,{...c,club:'1W',normal:c.club,elevation:c.height,...changes});
};
test('quadrants, boundaries and both representations of D',()=>{
  for (const [dial,angle,side] of [[0,0,'VF'],[40.7,40.7,'VF'],[90,90,'VF'],[124.3,55.7,'VB'],[159.1,20.9,'VB'],[180,0,'VB'],[209,29,'VB'],[235.7,55.7,'VB'],[270,90,'VF'],[354.8,5.2,'VF'],[360,0,'VF']]) {
    const w=manualWind(dial);
    assert.equal(w.angle,angle);
    assert.equal(w.windSide,side);
    assert.equal(w.crosswind,dial===90||dial===270);
  }
});
test('invalid data and unsupported range never silently select a profile', async()=>{
  for(const input of [{dial:null},{dial:-1},{dial:361},{normal:278},{normal:303},{wind:10},{wind:-1},{wind:1.5},{distance:0},{elevation:null},{elevation:21}])
    assert.ok((await replay('292b',input)).error);
  for (let spin=0;spin<=11;spin++) assert.ok(supportedSpin(spin));
  for (const spin of [null,-1,12,10.5]) assert.equal(supportedSpin(spin),false);
});
test('A preserves two scenarios and the miss at 0.60 degrees',async()=>{
  const {rows}=await replay('291a');
  assert.deepEqual(rows.map(r=>r.spin),[11,10]);
  assert.equal(rows[1].percent.toFixed(2),'93.69');
  assert.equal((cases['291a'].actual.caliper-rows[1].caliper).toFixed(2),'-1.24');
  assert.equal(rows[1].aim.aimDegrees.toFixed(2),'0.60');
  assert.match(cases['291a'].notes,/พลาด/);
});
test('B blends only matching Spin and leaves observed Spin unknown',async()=>{
  const {rows:[r]}=await replay('291b');
  assert.equal(cases['291b'].actual.spin,undefined);
  assert.equal(r.spin,11);
  assert.equal(r.caliper.toFixed(2),'263.63');
  assert.equal(r.percent.toFixed(2),'90.66');
  assert.equal(r.aim.side,null);
  assert.equal(r.aim.aimDegrees.toFixed(2),'0.11');
});
test('C lacks wind direction and confirmed Caliper',async()=>{
  assert.ok((await replay('292a')).error);
  assert.equal(cases['292a'].gauge,260.5);
  assert.equal(cases['292a'].actual.caliper,undefined);
});
test('D remains unconfirmed, no spin averaging or early PB rounding',async()=>{
  const {rows,experimental}=await replay('292b');
  assert.equal(experimental,true);
  assert.deepEqual(cases['292b'].actual,{});
  assert.deepEqual(rows.map(r=>[r.spin,r.caliper.toFixed(2),r.pb.toFixed(3),formatPB4(r.pb),r.aim.aimDegrees.toFixed(2)]),
    [[11,'257.40','5.838','1.46','0.50'],[10,'259.22','5.209','1.30','0.44']]);
  assert.deepEqual((await replay('292b',{dial:124.3})).rows,rows);
  assert.notDeepEqual((await replay('292b',{elevation:0})).rows,rows);
});
test('285 baseline and 280 direct workbook',async()=>{
  const {rows:[r]}=await replay('285b');
  assert.equal(r.caliper.toFixed(2),'255.69');
  assert.equal(r.aim.aimDegrees.toFixed(2),'1.17');
  assert.equal((await replay('285b',{normal:280})).experimental,false);
});

const woodCases = JSON.parse(readFileSync(new URL('./three-wood-calc.json',import.meta.url)));
for (const c of woodCases) {
  test('3W Calc reference '+c.distance+'y '+c.side,async()=>{
    const dial=c.side==='VF'?c.angle:180-c.angle;
    const input={...c,club:'3W',dial};
    const direct=await dunk(load,{...input,normal:240});
    const comparison=await dunk(load,{...input,normal:252,experimental:true});
    assert.equal(direct.experimental,false);
    assert.equal(comparison.comparison,true);
    for (const r of [...direct.rows,...comparison.rows]) {
      const expected=c.outputs[r.range??240];
      const actual=[r.pb,r.excelPercent??r.percent,r.caliper,r.spin];
      actual.forEach((value,i)=>assert.ok(Math.abs(value-expected[i])<1e-9));
      if (r.range) assert.equal(r.percent,r.caliper/252*100);
    }
  });
}
test('252y requires opt-in and never falls back to 240y or 1W',async()=>{
  const shot={club:'3W',normal:252,distance:181.14,elevation:-.30,wind:4,dial:128.6};
  const seen=[];
  const read = key=>{seen.push(key);return load(key);};
  assert.ok((await dunk(read,shot)).error);
  assert.deepEqual(seen,[]);
  const result=await dunk(read,{...shot,experimental:true});
  assert.deepEqual(seen,['286-6-3w','302-8-3w']);
  assert.equal(result.direction.windSide,'VB');
  assert.equal(result.direction.angle,51.4);
  assert.deepEqual(result.rows.map(r=>r.spin),[11,10]);
  for (const bad of [{normal:251},{normal:262},{distance:130},{distance:224},{elevation:21},{club:'4W'}])
    assert.ok((await dunk(load,{...shot,experimental:true,...bad})).error);
  assert.ok((await dunk(()=>null,{...shot,experimental:true})).error);
});
